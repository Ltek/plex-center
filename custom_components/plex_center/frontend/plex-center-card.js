// Plex Center Card (Ltek) — Home Assistant Dashboard card, the front end of the Plex Center integration
// Version: v2026.12.17.215
//
// Browse Plex and play on your TVs. All Plex data and playback come from the Plex Center integration
// (websocket plex_center/* and the plex_center.play / plex_center.control actions): the card holds no
// Plex token. Each TV shows the libraries, Continue Watching and watched marks of the Plex Home user that
// TV's Plex app uses.
//
// The Home-row look (poster / fanart items, title + four lines with $keywords, date formats) is adapted
// from upcoming-media-card by the custom-cards team (MIT); see LICENSE.
//
// Vanilla JS, single file, light DOM. The stylesheet is a constant (no config value is ever written into
// it); per-card values are custom properties on the card root. Renders once, then patches.

const BUILD_NUMBER = 'v2026.12.17.215';
const CARD_TAG = 'plex-center-card';
const EDITOR_TAG = 'plex-center-card-editor';
const PREVIEW_MAX_S = 60;          // Plex plays a 30 s preview on a title page; longer = real playback
const PHONE_MAX_W = 600;           // auto layout: narrower than this is the phone layout
/** A phone, whichever way it's held: a touch screen whose short side is under 500 px (auto layout: phone in landscape too). */
function isPhoneDevice() {
  try {
    const sw = globalThis.screen?.width || 0, sh = globalThis.screen?.height || 0;
    return !!sw && !!sh && Math.min(sw, sh) < 500 && !!globalThis.matchMedia?.('(pointer: coarse)')?.matches;
  } catch { return false; }
}
const PAGE = 60;                   // items per page
const REFRESH_MS = 60 * 1000;      // config / hubs refresh
const SESSIONS_MS = 15 * 1000;     // Watching now refresh

const THEME_COLORS = [
  ['var(--primary-color)', 'Primary'],
  ['var(--accent-color)', 'Accent'],
  ['var(--primary-text-color)', 'Primary text'],
  ['var(--secondary-text-color)', 'Secondary text'],
  ['var(--disabled-text-color)', 'Disabled text'],
  ['var(--state-active-color)', 'State active'],
  ['var(--error-color)', 'Error'],
  ['var(--warning-color)', 'Warning'],
  ['var(--success-color)', 'Success'],
  ['var(--info-color)', 'Info'],
];

// key → [label, "unset" label, seed hex, css custom property]
const COLOR_DEFS = {
  accent_color: ['Accent', 'Theme accent', '#e5a00d', '--plc-accent'],
  card_bg: ['Background', 'Theme card background', '#1c1c1c', null],
  card_border_color: ['Border color', 'Theme border', '#444444', null],
  title_color: ['Row titles', 'Theme text', '#ffffff', '--plc-title-c'],
  line_color: ['Row lines', 'Theme secondary text', '#bbbbbb', '--plc-line-c'],
  flag_color: ['"New" flag', 'Accent', '#e5a00d', '--plc-flag-c'],
  page_text_color: ['Not active', 'The preset', '#bbbbbb', '--pmu-c'],
  page_active_text_color: ['Active', 'The preset', '#ffffff', '--pmu-ac'],
  page_icon_color: ['Not active', 'The preset', '#bbbbbb', '--pmu-ic'],
  page_active_icon_color: ['Active', 'The preset', '#e5a00d', '--pmu-aic'],
  page_bg: ['Not active', 'The preset', '#2a2a2a', '--pmu-bg'],
  page_active_bg: ['Active', 'The preset', '#3a3a3a', '--pmu-abg'],
  page_border_color: ['Not active', 'The preset', '#555555', '--pmu-bc'],
  page_active_border_color: ['Active', 'The preset', '#e5a00d', '--pmu-abc'],
  page_grad_color: ['Not active', 'Accent', '#e5a00d', '--pmu-gc'],
  page_active_grad_color: ['Active', 'Same as not active', '#e5a00d', '--pmu-agc'],
  page_glow_color: ['Color', 'Accent', '#e5a00d', '--pmu-glc'],
  page_shadow_color: ['Color', 'Black', '#000000', '--pmu-shc'],
  remote_bg: ['Background', 'Black', '#0b0d10', '--plc-rm-bg'],
  remote_panel: ['Buttons', 'Near black', '#12161a', '--plc-rm-p'],
  remote_accent: ['Icons and text', 'Gold', '#c9a35a', '--plc-rm-a'],
};
/** Page button style: groups like the Style Builder. A checked group (page_groups) uses its own values; unchecked = the preset. */
const PAGE_GROUPS = [
  ['content', 'Content', ['page_show_icon', 'page_show_label', 'page_icon_pos']],
  ['background', 'Background', ['page_bg', 'page_active_bg']],
  ['border', 'Line border', ['page_border_width', 'page_border_color', 'page_active_border_color', 'page_underline']],
  ['gradient', 'Gradient border', ['page_grad', 'page_grad_sides', 'page_grad_width', 'page_grad_color', 'page_active_grad_color']],
  ['glow', 'Glow', ['page_glow', 'page_glow_color', 'page_glow_blur', 'page_glow_spread', 'page_glow_opacity']],
  ['shadow', 'Drop shadow', ['page_shadow', 'page_shadow_x', 'page_shadow_y', 'page_shadow_blur', 'page_shadow_spread', 'page_shadow_color', 'page_shadow_opacity']],
  ['text', 'Text', ['page_text_px', 'page_weight', 'page_text_color', 'page_active_text_color']],
  ['icon', 'Icon', ['page_icon_px', 'page_icon_color', 'page_active_icon_color']],
  ['shape', 'Button shape', ['page_radius', 'page_height', 'page_gap']],
];
const PAGE_ALL = PAGE_GROUPS.flatMap(([, , k]) => k);
const PAGE_BASE = { page_show_icon: true, page_show_label: true, page_icon_pos: 'beside', page_text_px: 14, page_weight: '600', page_icon_px: 18, page_radius: 8, page_height: 36,
  page_gap: 6, page_border_width: 0, page_underline: false, page_grad: false, page_grad_sides: 'top_bottom', page_grad_width: 1, page_glow: 'off', page_glow_blur: 14,
  page_glow_spread: 2, page_glow_opacity: 55, page_shadow: false, page_shadow_x: 0, page_shadow_y: 4, page_shadow_blur: 12, page_shadow_spread: 0, page_shadow_opacity: 35 };
const PAGE_PRESETS = {
  standard: { name: 'Standard (icon above the name)', ...PAGE_BASE, page_icon_pos: 'above', page_text_px: 11, page_icon_px: 22, page_radius: 10, page_height: 52, page_gap: 2 },
  underline: { name: 'Underline', ...PAGE_BASE, page_show_icon: false, page_weight: '700', page_gap: 4, page_underline: true },
  pill: { name: 'Pill', ...PAGE_BASE, page_radius: 999 },
  outline: { name: 'Outline', ...PAGE_BASE, page_radius: 999, page_border_width: 1 },
  glass: { name: 'Glass', ...PAGE_BASE, page_radius: 12, page_height: 38, page_border_width: 1, page_glow: 'active', page_shadow: true, page_shadow_blur: 14, page_shadow_opacity: 25 },
  neon: { name: 'Neon', ...PAGE_BASE, page_grad: true, page_glow: 'active', page_shadow: true, page_shadow_opacity: 50 },
};
/** The page buttons' settings: the preset, with the checked groups' own values on top. */
/** A saved preset of this card: { name, base (a built-in), groups, values }. page_style 'custom:<id>' picks one. */
const savedPreset = (c, style = c.page_style) => (String(style || '').startsWith('custom:') ? (c.page_presets || {})[String(style).slice(7)] || null : null);
/** The look of the chosen preset alone (built-in, or saved = its built-in base with its own groups on top). */
function presetLook(c) {
  const sp = savedPreset(c);
  const base = sp ? (PAGE_PRESETS[sp.base] ? sp.base : 'standard') : PAGE_PRESETS[c.page_style] ? c.page_style : 'standard';
  const out = { style: base, ...PAGE_PRESETS[base] };
  if (sp) { const on = new Set(sp.groups || []); for (const [g, , keys] of PAGE_GROUPS) if (on.has(g)) for (const k of keys) if (sp.values?.[k] !== undefined) out[k] = sp.values[k]; }
  return out;
}
/** The page buttons' settings: the preset, with the card's checked groups on top. */
function pageLook(c) {
  const out = presetLook(c);
  const on = new Set(Array.isArray(c.page_groups) ? c.page_groups : []);
  for (const [g, , keys] of PAGE_GROUPS) if (on.has(g)) for (const k of keys) if (c[k] !== undefined) out[k] = c[k];
  if (!out.page_show_icon && !out.page_show_label) out.page_show_label = true;
  return out;
}
/** Everything that makes the current look, flattened onto a built-in base: for export and for saving a preset. */
function flatPageStyle(c) {
  const sp = savedPreset(c), base = presetLook(c).style;
  const groups = new Set([...(sp?.groups || []), ...(Array.isArray(c.page_groups) ? c.page_groups : [])]);
  const values = {};
  for (const [g, , keys] of PAGE_GROUPS) {
    if (!groups.has(g)) continue;
    for (const k of keys) { const v = (Array.isArray(c.page_groups) && c.page_groups.includes(g) && c[k] !== undefined) ? c[k] : sp?.values?.[k]; if (v !== undefined) values[k] = v; }
  }
  return { base, groups: PAGE_GROUPS.map(([g]) => g).filter((g) => groups.has(g)), values };
}
/** Export: the page button style as text (page icons stay with the card: they name its own pages). */
function exportPageStyle(c) {
  const f = flatPageStyle(c), sp = savedPreset(c);
  const style = { page_style: f.base, ...(f.groups.length ? { page_groups: f.groups } : {}), ...f.values };
  return { kind: 'plex-center/page-style', v: 1, ...(sp?.name ? { name: sp.name } : {}), style };
}
const HEX = (v) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : '');
/** A Color Light Manager Button Style (flat, a { layers } stack, or the library envelope) → page style settings. */
function fromClmButtonStyle(o) {
  if (o && typeof o === 'object' && o.color_light_manager_button_styles !== undefined) {
    const presets = Object.values(o.presets || {});
    if (!presets.length) throw new Error('The Button Styles export has no styles in it.');
    o = presets[0];
  }
  if (o && Array.isArray(o.layers)) o = Object.assign({}, ...o.layers.map((l) => l?.groups || {}));
  else if (o && o.groups && typeof o.groups === 'object') o = o.groups;
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const out = { page_style: 'neon', page_show_icon: true, page_show_label: true, page_icon_pos: 'beside' };
  const bg = o.button_style;
  if (bg === 'transparent') { out.page_bg = 'transparent'; out.page_active_bg = 'transparent'; }
  const bw = o.button_border_enabled ? Math.max(1, num(o.button_border_width, 1)) : 0;
  out.page_border_width = bw;
  if (bw && o.button_border_color_mode !== 'match' && HEX(o.button_border_color)) out.page_border_color = out.page_active_border_color = HEX(o.button_border_color);
  const g = o.button_border_gradient || {};
  out.page_grad = !!g.enabled;
  if (g.enabled) {
    const sd = g.sides || {}, on = ['top', 'bottom', 'left', 'right'].filter((x) => sd[x]);
    out.page_grad_sides = on.length === 4 ? 'all' : on.join(',') === 'top,bottom' ? 'top_bottom' : on.includes('bottom') ? 'bottom' : on.includes('top') ? 'top' : 'top_bottom';
    out.page_grad_width = Math.max(1, num(g.width, 1));
    const mid = (g.stops || []).map((x) => x?.color).find((x) => x && x !== 'transparent');
    if (HEX(mid)) out.page_grad_color = HEX(mid);   // "match" (the light's color) becomes the Accent
  }
  out.page_glow = !o.button_glow_enabled ? 'off' : o.button_glow_condition === 'always' ? 'always' : 'active';
  if (o.button_glow_enabled) {
    if (HEX(o.button_glow_color) && o.button_glow_color_mode !== 'match') out.page_glow_color = HEX(o.button_glow_color);
    out.page_glow_blur = num(o.button_glow_blur, 14); out.page_glow_spread = num(o.button_glow_spread, 2);
    out.page_glow_opacity = Math.round(Math.min(1, num(o.button_glow_opacity, 0.55) * num(o.button_glow_intensity, 1)) * 100);
  }
  out.page_shadow = !!o.button_shadow_enabled;
  if (o.button_shadow_enabled) {
    if (HEX(o.button_shadow_color)) out.page_shadow_color = HEX(o.button_shadow_color);
    for (const k of ['x', 'y', 'blur', 'spread']) out[`page_shadow_${k}`] = num(o[`button_shadow_${k}`], PAGE_BASE[`page_shadow_${k}`]);
    out.page_shadow_opacity = Math.round(Math.min(1, num(o.button_shadow_opacity, 0.35)) * 100);
  }
  if (num(o.button_font_size, 0) > 0) out.page_text_px = num(o.button_font_size, 14);
  if (['400', '500', '600', '700', '800'].includes(String(o.button_name_weight))) out.page_weight = String(o.button_name_weight);
  if (o.button_name_color_mode !== 'inherit' && HEX(o.button_name_color)) out.page_text_color = out.page_active_text_color = HEX(o.button_name_color);
  if (num(o.button_icon_size, 0) > 0) out.page_icon_px = num(o.button_icon_size, 18);
  if (o.button_icon_color_mode !== 'match' && HEX(o.button_icon_color)) out.page_icon_color = out.page_active_icon_color = HEX(o.button_icon_color);
  if (o.button_border_radius !== undefined) out.page_radius = num(o.button_border_radius, 8);
  if (num(o.button_height, 0) > 0) out.page_height = num(o.button_height, 36);
  if (o.gap !== undefined) out.page_gap = num(o.gap, 6);
  out.page_groups = PAGE_GROUPS.map(([gr]) => gr);
  return out;
}
/** Import: our export, or a Color Light Manager Button Style. Returns the settings to apply (throws with a readable reason). */
function importPageStyle(text) {
  let o;
  try { o = JSON.parse(String(text || '').trim()); } catch { throw new Error('That isn\'t valid JSON.'); }
  if (!o || typeof o !== 'object') throw new Error('That isn\'t a style.');
  let st;
  if (o.kind === 'plex-center/page-style') st = { ...(o.style || {}) };
  else if (Object.keys(o).some((k) => k.startsWith('button_')) || o.layers || o.groups || o.color_light_manager_button_styles !== undefined) st = fromClmButtonStyle(o);
  else throw new Error('Not a Plex Center page style or a Color Light Manager Button Style.');
  const out = {};
  if (PAGE_PRESETS[st.page_style]) out.page_style = st.page_style;
  if (Array.isArray(st.page_groups)) out.page_groups = st.page_groups.filter((g) => PAGE_GROUPS.some(([x]) => x === g));
  for (const k of PAGE_ALL) if (st[k] !== undefined && st[k] !== '') out[k] = COLOR_DEFS[k] ? String(st[k]).replace(/[;{}<>]/g, '') : st[k];
  return out;
}

/** Page buttons markup (the card and the editor's sample): items = [{ id, title, icon, on, attr }]. */
function pageButtonsHtml(c, items) {
  const pl = pageLook(c), n = (k) => Number(pl[k]) || 0, pct = (k) => Math.max(0, Math.min(100, n(k)));
  const shadow = pl.page_shadow ? `${n('page_shadow_x')}px ${n('page_shadow_y')}px ${n('page_shadow_blur')}px ${n('page_shadow_spread')}px color-mix(in srgb, var(--pmu-shc, #000) ${pct('page_shadow_opacity')}%, transparent)` : '';
  const glow = `0 0 ${n('page_glow_blur')}px ${n('page_glow_spread')}px color-mix(in srgb, var(--pmu-glc, var(--plc-a)) ${pct('page_glow_opacity')}%, transparent)`;
  const list = (xs) => xs.filter(Boolean).join(', ') || 'none';
  const bs = list([shadow, pl.page_glow === 'always' && glow]);
  const bsa = list([shadow, pl.page_glow !== 'off' && glow, pl.page_underline && 'inset 0 -2px 0 var(--pmu-abc, var(--plc-a))']);
  let grad = '';
  if (pl.page_grad) {
    const w = Math.max(1, n('page_grad_width')), sides = { top_bottom: ['top', 'bottom'], top: ['top'], bottom: ['bottom'], all: ['top', 'bottom', 'left', 'right'] }[pl.page_grad_sides] || ['top', 'bottom'];
    const img = (col) => sides.map((sd) => `linear-gradient(${sd === 'left' || sd === 'right' ? 180 : 90}deg, transparent, ${col}, transparent)`).join(', ');
    grad = `--pm-gi:${img('var(--pmu-gc, var(--plc-a))')};--pm-gia:${img('var(--pmu-agc, var(--pmu-gc, var(--plc-a)))')};--pm-gp:${sides.join(', ')};`
      + `--pm-gs:${sides.map((sd) => (sd === 'left' || sd === 'right' ? `${w}px 100%` : `100% ${w}px`)).join(', ')};`;
  }
  // The bar scrolls sideways, and a scrolling box clips what's drawn outside it: give the glow / shadow room inside.
  const reach = Math.max(pl.page_glow !== 'off' ? n('page_glow_blur') + n('page_glow_spread') : 0,
    pl.page_shadow ? n('page_shadow_blur') + Math.max(0, n('page_shadow_spread')) + Math.max(Math.abs(n('page_shadow_x')), Math.abs(n('page_shadow_y'))) : 0);
  const pad = Math.min(24, Math.ceil(reach));
  const vars = `--pm-pad:${pad}px;--pm-fs:${n('page_text_px')}px;--pm-is:${n('page_icon_px')}px;--pm-r:${n('page_radius')}px;--pm-h:${n('page_height')}px;--pm-gap:${n('page_gap')}px;`
    + `--pm-bw:${n('page_border_width')}px;--pm-fw:${esc(String(pl.page_weight))};--pm-bs:${bs};--pm-bsa:${bsa};${grad}`;
  const cls = `plc-tabs pm pm-${pl.style}${pl.page_icon_pos === 'above' ? ' pm-above' : ''}`;
  return `<div class="${cls}" role="tablist" style="${vars}">${items.map((t) => `<button class="plc-tab${t.on ? ' on' : ''}" ${t.attr || ''} title="${esc(t.title)}">${
    pl.page_show_icon ? `<ha-icon icon="${esc(t.icon)}"></ha-icon>` : ''}${pl.page_show_label ? `<span class="plc-tab-n">${esc(t.title)}</span>` : ''}</button>`).join('')}</div>`;
}
const SIZE_PX = { title_size: { large: 17, medium: 14, small: 12 }, line_size: { large: 14, medium: 12, small: 11 } };
const SHADOWS = { none: 'none', soft: '0 2px 8px rgba(0,0,0,.25)', strong: '0 8px 28px rgba(0,0,0,.55)' };
const HEADER_ITEMS = [['title', 'Title'], ['tabs', 'Page menu (Home and libraries)'], ['search', 'Search'], ['surprise', 'Surprise me'],
  ['watched', 'All / Unwatched'], ['genre', 'Genre'], ['decade', 'Decade'], ['rating', 'Content rating'], ['length', 'Under 2 h (movies)'],
  ['sort', 'Sort'], ['view', 'Grid / list switch'], ['filterbtn', 'Filters button (opens the Filters popup)'], ['achips', 'Active filters (a chip per filter that is on)'], ['watchchip', 'Watching now (a chip that opens the cards)'], ['remote', 'Showtime Remote (an icon that opens it)'], ['tvs', 'TV picker'], ['activity', 'Activity (power on / off the TV\'s room, Easy AV Control)']];
const SORT_OPTS = [['title', 'A → Z'], ['added', 'Recently added'], ['released', 'Release date'], ['year', 'Year'], ['rating', 'Rating'], ['viewed', 'Last watched']];
const FLABEL = { watched: 'Show', genre: 'Genre', decade: 'Decade', rating: 'Rating', sort: 'Sort', length: 'Length', view: 'View' };
/** An icon for each controls-layout item (editor list). */
const ITEM_ICONS = { title: 'mdi:format-title', tabs: 'mdi:tab', search: 'mdi:magnify', surprise: 'mdi:auto-fix', watched: 'mdi:eye-check-outline',
  genre: 'mdi:drama-masks', decade: 'mdi:calendar-range', rating: 'mdi:shield-account-outline', length: 'mdi:timer-outline', sort: 'mdi:sort',
  view: 'mdi:view-grid-outline', filterbtn: 'mdi:filter-variant', achips: 'mdi:filter-check-outline', watchchip: 'mdi:account-eye', remote: 'mdi:remote-tv', tvs: 'mdi:television', activity: 'mdi:power' };
/** Library filter items: each can sit in the header / footer or in the Filters popup. */
const FILTER_IDS = new Set(['watched', 'genre', 'decade', 'rating', 'length', 'sort', 'view']);
/** Styles an item can be shown in (first = default). */
const ITEM_STYLES = { watched: [['buttons', 'All | Unwatched buttons'], ['chip', 'A chip with a menu']],
  genre: [['chip', 'A chip with a menu'], ['dropdown', 'A dropdown']], decade: [['chip', 'A chip with a menu'], ['dropdown', 'A dropdown']],
  rating: [['chip', 'A chip with a menu'], ['dropdown', 'A dropdown']], sort: [['chip', 'A chip with a menu'], ['dropdown', 'A dropdown']],
  activity: [['both', 'Icon and label'], ['icon', 'Icon only'], ['label', 'Label only']], filterbtn: [['chip', 'A chip with the word Filters'], ['icon', 'Icon only']] };
/** Large screens (2026.12.15): search and Surprise me left, the page menu in the middle, the TVs on the right, all on
 *  the first row; a library's filters on the second. No title. */
const DEFAULT_HEADER = [
  { id: 'title', section: 'library', row: 1, align: 'left', hidden: true },
  { id: 'search', section: 'library', row: 1, align: 'left' }, { id: 'surprise', section: 'library', row: 1, align: 'left' },
  { id: 'tabs', section: 'library', row: 1, align: 'center' },
  { id: 'tvs', section: 'library', row: 1, align: 'right' }, { id: 'activity', section: 'library', row: 1, align: 'right' },
  ...['watched', 'genre', 'decade', 'rating', 'length', 'sort', 'view', 'filterbtn'].map((id) => ({ id, section: 'library', row: 2, align: 'left' })),
  { id: 'achips', section: 'library', row: 3, align: 'left', hidden: true },
  { id: 'watchchip', section: 'library', row: 1, align: 'right', hidden: true }, { id: 'remote', section: 'library', row: 1, align: 'right', hidden: true }];
/** Portrait tablets: too narrow for that first row; the page menu and search, then the TVs. No title. */
const DEFAULT_HEADER_TP = [
  { id: 'title', section: 'library', row: 1, align: 'left', hidden: true }, { id: 'tabs', section: 'library', row: 1, align: 'left' },
  { id: 'search', section: 'library', row: 1, align: 'right' }, { id: 'surprise', section: 'library', row: 1, align: 'right' },
  ...['watched', 'genre', 'decade', 'rating', 'length', 'sort', 'view', 'filterbtn'].map((id) => ({ id, section: 'library', row: 1, align: 'right' })),
  { id: 'tvs', section: 'library', row: 2, align: 'left' }, { id: 'activity', section: 'library', row: 2, align: 'left' },
  { id: 'achips', section: 'library', row: 3, align: 'left', hidden: true },
  { id: 'watchchip', section: 'library', row: 1, align: 'right', hidden: true }, { id: 'remote', section: 'library', row: 1, align: 'right', hidden: true }];
/** Phones (2026.12.15): every control in a bar fixed to the bottom of the screen, in thumb reach. */
const DEFAULT_HEADER_PHONE = [
  { id: 'title', section: 'library', row: 1, align: 'left', hidden: true },
  { id: 'achips', section: 'footer', row: 1, align: 'left' },
  { id: 'tvs', section: 'footer', row: 2, align: 'left' }, { id: 'activity', section: 'footer', row: 2, align: 'left', style: 'icon' },
  { id: 'tabs', section: 'footer', row: 2, align: 'center' },
  { id: 'search', section: 'footer', row: 2, align: 'right' }, { id: 'surprise', section: 'footer', row: 2, align: 'right' },
  { id: 'filterbtn', section: 'footer', row: 2, align: 'right', style: 'icon' },
  ...['watched', 'genre', 'decade', 'rating', 'length', 'sort', 'view'].map((id) => ({ id, section: 'popover', row: 1, align: 'right' })),
  { id: 'watchchip', section: 'library', row: 1, align: 'right', hidden: true },
  { id: 'remote', section: 'library', row: 1, align: 'right', hidden: true }];
const ALIGNS = ['left', 'center', 'right'];
const PLACES = ['library', 'player', 'footer', 'popover'];
const HOME_BUILTIN = [['watching', 'Watching now'], ['continue', 'Continue watching'], ['next', 'Next Episode'], ['recent', 'Recently Added'], ['soon', 'Coming Soon']];
const SEC_TYPE_TITLE = { recent: 'Recently Added', upcoming: 'Coming Soon', plexhub: 'Plex row' };
const SEC_TYPE_ICON = { recent: 'mdi:plex', upcoming: 'mdi:calendar-clock', plexhub: 'mdi:star-shooting-outline', sensor: 'mdi:view-carousel' };
const SEC_KIND = { recent: 'recent', upcoming: 'soon', plexhub: 'hub' };
/** Section type of an id: 'recent' | 'upcoming' | 'sensor' | null. */
/** Sections that can show as a banner (one item at a time, with its buttons). */
const bannerOk = (c, id) => id === 'continue' || id === 'next' || ['recent', 'upcoming'].includes(secType(c, id));
function secType(c, id) {
  if (id === 'recent') return 'recent';
  if (id === 'soon') return 'upcoming';
  const x = (c.home_extra || []).find((e) => e.id === id);
  return x ? x.type : null;
}
/** Upcoming-media sensors that list coming releases (not Plex's own recently added), with what they hold. */
function upcomingSensors(hass, conf) {
  return (conf?.upcoming_sensors || []).filter((id) => !/recently_added/i.test(id)).map((id) => ({
    id, kind: /radarr|movie/i.test(id) ? 'movie' : /sonarr|tv|show|episode/i.test(id) ? 'show' : 'both' }));
}
/** The four screens, each with its own full set of display settings (no sharing between them). */
const SCREENS = [['tablet_landscape', 'Tablet / computer: landscape'], ['tablet_portrait', 'Tablet / computer: portrait'],
  ['phone_portrait', 'Phone: portrait'], ['phone_landscape', 'Phone: landscape']];
const SCREEN_SETTINGS = {
  tablet: { scale: 100, view: 'grid', search: 'field', tvs: 'chips', tabs: 'tabs', filters: 'layout', header: 'main', hide: false, swipe: false, now_playing: 'panel', footer_sticky: false },
  phone: { scale: 100, view: 'grid', search: 'icon', tvs: 'chip', tabs: 'single', filters: 'popover', header: 'one_row', hide: true, swipe: false, now_playing: 'off', footer_sticky: true },
};
const SCREEN_ACROSS = { tablet_landscape: 6, tablet_portrait: 4, phone_portrait: 3, phone_landscape: 5 };
const SCREEN_DEFAULTS = Object.fromEntries(SCREENS.flatMap(([sc]) => Object.entries({ ...SCREEN_SETTINGS[sc.split('_')[0]], across: SCREEN_ACROSS[sc],
}).map(([k, v]) => [`${sc}_${k}`, v])));

// ---------------------------------------------------------------------------------------------------- item look
/** Kinds of item, each with its own look per screen type (Appearance → Rows; the Calendar's in its panel for now). */
const ITEM_KINDS = [['watching', 'Watching now'], ['continue', 'Continue watching'], ['next', 'Next Episode'], ['recent', 'Recently Added'], ['soon', 'Coming Soon'],
  ['hub', 'Plex rows'], ['library', 'Library grid'], ['calendar', 'Calendar']];
/** The text lines of an item: [id, label, default size px, default weight]. */
const LOOK_LINES = [['title', 'Title', 15, '700'], ['info', 'Episode / release info', 12, '600'], ['when', 'Air date and time', 12, '400'], ['meta', 'Network / studio · runtime', 11, '400'],
  ['extra', 'Line 4', 12, '400']];
const LOOK_BASE = { image: 'poster', border: true, type_icon: false, time_corner: false, status: true, text_bg: 'gradient', text_bg_opacity: 90, text_bg_dir: 'bottom', text_bg_reach: 65, text_bg_start: 0, text_bg_blur: 0, box_dir: 'none', box_start: 50, fade_width: 62, fade_dist: 45, fade_start: 0,
  ...Object.fromEntries(LOOK_LINES.flatMap(([id, , px, w]) => [[`${id}_show`, true], [`${id}_px`, px], [`${id}_weight`, w], [`${id}_color`, '']])) };
const LOOK_KEYS = Object.keys(LOOK_BASE);
/** Defaults per kind: rows have no border unless asked for; the Calendar has its type-colour border. */
const ROW_TEXT = { title_px: 14, title_weight: '700', ...Object.fromEntries(['info', 'when', 'meta', 'extra'].flatMap((id) => [[`${id}_px`, 12], [`${id}_weight`, '400']])) };
const lookBase = (kind) => (kind === 'calendar' ? LOOK_BASE : { ...LOOK_BASE, border: false, ...ROW_TEXT });
/** Coming Soon and Recently Added with fanart or a fanart fade: defaults made for them (a dark border, no text
 *  backdrop, bigger text; one item per row, 130 px tall, flags as labels). The accent border stays off. */
const FAN_LOOK = { text_bg: 'none', title_px: 17, info_px: 14, when_px: 14, meta_px: 14, extra_px: 14 };
const FAN_SEC = { size: 87, list_w: 4000, flag_style: 'labels' };
const fanKind = (id) => /^(soon|recent|next|continue)(-\d+)?$/.test(String(id));
/** On phones, Continue watching, Recently Added and Coming Soon are fanart cards by default (2 across, shorter):
 *  about twice the titles on a screen as tall posters. Next Episode and the library keep posters. */
const PHONE_FAN = (id) => /^(soon|recent|continue)(-\d+)?$/.test(String(id));
const PHONE_FAN_LOOK = { title_px: 14, info_px: 12, when_px: 12, meta_px: 11, extra_px: 11 };
/** The picture a kind shows when the card doesn't say: fanart on phones (above), else the card's image style. */
function defImage(c, kind, screen = c._screen) {
  const st = cfg(c, 'image_style');
  if (c.image_style === undefined && String(screen || '').startsWith('phone') && PHONE_FAN(kind)) return 'fanart';
  return st === 'fanart' ? 'fanart' : 'poster';
}
/** A look setting's default for a kind on a screen (what it is when the card doesn't set it): the editor stores
 *  a value only when it differs, so turning a setting off sticks even where the default is on. */
function lookDefault(c, kind, screen, f) {
  if (f === 'image') return kind === 'calendar' ? lookBase(kind)[f] : defImage(c, kind, screen);
  const k = `${kind}:${screen}`, own = c.looks?.[k] || {};
  return lookFor({ ...c, looks: { ...(c.looks || {}), [k]: own.image ? { image: own.image } : {} } }, kind, screen)[f];
}
/** The look of a kind on a screen: built-in defaults with the card's values on top. */
function lookFor(c, kind, screen) {
  const own = (c.looks || {})[`${kind}:${screen}`] || {};
  const out = { ...lookBase(kind), ...(kind === 'calendar' ? {} : { image: defImage(c, kind, screen) }) };
  const secImg = c.sec_styles?.[`${kind}:${screen}`]?.image;
  if (fanKind(kind) && ['fanart', 'fade'].includes(own.image || secImg || out.image)) Object.assign(out, FAN_LOOK, String(screen).startsWith('phone') ? PHONE_FAN_LOOK : {});
  for (const k of LOOK_KEYS) if (own[k] !== undefined && own[k] !== '') out[k] = own[k];
  return out;
}
function cleanLooks(c) {
  // 2026.11.16.52: the card-wide image style and a row's line sizes / colours (Info Lines) are per screen Visuals now
  if (c.image_style === 'fanart') {
    const looks = { ...(c.looks || {}) };
    for (const kind of ['watching', 'continue', 'library', ...homeSections(c).map(([id]) => id).filter((id) => /^(recent|soon|hub)/.test(id))]) for (const [sc] of SCREENS) {
      const k = `${kind}:${sc}`; if (!(looks[k] && looks[k].image)) looks[k] = { ...(looks[k] || {}), image: 'fanart' };
    }
    c.looks = looks;
  }
  delete c.image_style;
  for (const [id, st] of Object.entries(c.home_style || {})) {
    if (!st) continue;
    const moved = {};
    [['l1', 'info'], ['l2', 'when'], ['l3', 'meta'], ['l4', 'extra']].forEach(([o, n]) => {
      if (st[`${o}_px`] !== undefined) { moved[`${n}_px`] = Number(st[`${o}_px`]); delete st[`${o}_px`]; }
      if (st[`${o}_color`]) { moved[`${n}_color`] = st[`${o}_color`]; delete st[`${o}_color`]; }
    });
    if (!Object.keys(moved).length) continue;
    const looks = { ...(c.looks || {}) };
    for (const [sc] of SCREENS) { const k = `${id}:${sc}`; looks[k] = { ...moved, ...(looks[k] || {}) }; }
    c.looks = looks;
  }
  // 2026.11.16.51: a Home row's image (its old pencil setting) is per screen now: copied to every screen type
  for (const [id, st] of Object.entries(c.home_style || {})) {
    if (!st || !['poster', 'fanart'].includes(st.image)) continue;
    const looks = { ...(c.looks || {}) };
    for (const [sc] of SCREENS) { const k = `${id}:${sc}`; if (!(looks[k] && looks[k].image)) looks[k] = { ...(looks[k] || {}), image: st.image }; }
    c.looks = looks; delete st.image;
  }
  if (!c.looks || typeof c.looks !== 'object') { delete c.looks; return; }
  for (const [sc] of SCREENS) {
    const kl = c.looks[`hub:${sc}`];
    if (!kl) continue;
    for (const id of homeSections(c).map(([x]) => x).filter((x) => /^hub-\d+$/.test(x))) c.looks[`${id}:${sc}`] = { ...kl, ...(c.looks[`${id}:${sc}`] || {}) };
    delete c.looks[`hub:${sc}`];
  }
  const out = {};
  for (const [lk, o] of Object.entries(c.looks)) {
    const [kind, screen] = String(lk).split(':');
    if (!(ITEM_KINDS.some(([k]) => k === kind) || /^(recent|soon|hub)-\d+$/.test(kind)) || !SCREENS.some(([sc]) => sc === screen) || !o || typeof o !== 'object') continue;
    const keep = {}, base = lookBase(kind);
    for (const k of LOOK_KEYS) {
      let v = o[k];
      // a fanart content section has its own defaults: keep a value that differs from them
      const keep0 = fanKind(kind) && k in FAN_LOOK && String(v) !== String(FAN_LOOK[k]) && ['fanart', 'fade'].includes(o.image || c.sec_styles?.[lk]?.image);
      if (v === undefined || v === null || v === '' || (v === base[k] && !keep0 && (k !== 'image' || kind === 'calendar'))) continue;
      if (k.endsWith('_px')) { v = Number(v); if (!Number.isFinite(v) || (v === base[k] && !keep0)) continue; }
      if (k.endsWith('_color')) v = String(v).replace(/[;{}<>]/g, '');
      if (k === 'image' && !['poster', 'fanart', 'fade'].includes(v)) continue;
      if (k === 'text_bg' && !['gradient', 'box', 'none'].includes(v)) continue;
      if (['text_bg_opacity', 'text_bg_reach', 'text_bg_start', 'text_bg_blur', 'box_start', 'fade_width', 'fade_dist', 'fade_start'].includes(k)) { v = Math.max(0, Math.min(100, Number(v))); if (!Number.isFinite(v) || v === base[k]) continue; }
      if (k === 'text_bg_dir' && !GRAD_DIRS.some(([d]) => d === v)) continue;
      if (k === 'box_dir' && v !== 'none' && !GRAD_DIRS.some(([d]) => d === v)) continue;
      keep[k] = v;
    }
    const fl = cleanFields(kind, o.fields);
    if (fl) keep.fields = fl;
    if (Object.keys(keep).length) out[lk] = keep;
  }
  if (Object.keys(out).length) c.looks = out; else delete c.looks;
}
/** Text fields: what each kind of item can show, and where it goes by default: [id, label, line (0 = hidden), order]. */
const FIELD_SETS = {
  cal: [['title', 'Title', 1, 1], ['badge', 'New season / Premiere / Finale', 2, 1], ['episode', 'Episode (S01E02)', 2, 2], ['eptitle', 'Episode title', 2, 3],
    ['release', 'Release type (movies)', 2, 4], ['date', 'Air date', 3, 1], ['time', 'Time', 3, 2], ['network', 'Network / studio', 4, 1], ['runtime', 'Runtime', 4, 2]],
  row: [['title', 'Title', 1, 1], ['eptitle', 'Episode title', 2, 1], ['release', 'Release / added (day, date and time)', 3, 1], ['number', 'Episode (S01E02)', 4, 1],
    ['rating', 'Rating', 4, 2], ['runtime', 'Runtime', 4, 3], ['genres', 'Genres', 5, 1], ['year', 'Year', 2, 2, true], ['day', 'Day', 3, 2, true], ['date', 'Date', 3, 3, true],
    ['time', 'Time', 3, 4, true], ['studio', 'Studio / network', 4, 4, true]],
  watch: [['title', 'Title', 1, 1], ['number', 'Episode (S1 · E2)', 2, 1], ['eptitle', 'Episode title', 2, 2], ['year', 'Year (movies)', 2, 3],
    ['viewer', 'Who and where (user · player)', 3, 1], ['state', 'Paused', 3, 2]],
};
const fieldFamily = (kind) => (kind === 'calendar' ? 'cal' : kind === 'watching' ? 'watch' : 'row');
/** Old per-line "show" switches (title / info / when / meta / extra = lines 1–5) still hide the fields of that line. */
const LINE_IDS = ['title', 'info', 'when', 'meta', 'extra'];
/** The fields of a kind on a screen: id → { line, pos, px?, weight?, color? } (the defaults with what the card sets on top). */
function fieldLayout(kind, own = {}) {
  const set = own.fields && typeof own.fields === 'object' ? own.fields : null, out = {};
  for (const [id, , line, pos, hid] of FIELD_SETS[fieldFamily(kind)]) {
    const o = set?.[id] || {};
    const oldHide = !set && own[`${LINE_IDS[line - 1]}_show`] === false;
    // line 0 was "hidden" before the checkbox: keep the default line, hide it
    const ln = o.line !== undefined && Number(o.line) > 0 ? Number(o.line) : line;
    const hidden = o.hidden !== undefined ? !!o.hidden : (o.line !== undefined && Number(o.line) === 0) ? true : (set ? false : (!!hid || oldHide));
    out[id] = { line: ln, pos: o.pos !== undefined ? o.pos : pos, hidden };
    for (const k of ['px', 'weight', 'color']) if (o[k] !== undefined && o[k] !== '') out[id][k] = o[k];
  }
  return out;
}
function cleanFields(kind, f) {
  if (!f || typeof f !== 'object') return null;
  const out = {};
  for (const [id] of FIELD_SETS[fieldFamily(kind)]) {
    const o = f[id];
    if (!o || typeof o !== 'object') continue;
    const r = { line: Math.max(1, Math.min(5, Math.round(Number(o.line) || 1))), pos: Math.max(1, Math.min(9, Math.round(Number(o.pos) || 1))), hidden: !!o.hidden || Number(o.line) === 0 };
    if (Number.isFinite(Number(o.px)) && o.px !== '' && o.px != null) r.px = Math.max(8, Math.min(40, Number(o.px)));
    if (['400', '500', '600', '700', '800'].includes(String(o.weight))) r.weight = String(o.weight);
    if (o.color) r.color = String(o.color).replace(/[;{}<>"]/g, '');
    out[id] = r;
  }
  return Object.keys(out).length ? out : null;
}
/** The lines of an item: [[line no, html]] in order, each field a span (its own size / weight / colour), " · " between. */
function fieldLines(kind, own, vals) {
  const lay = fieldLayout(kind, own), lines = {};
  for (const [id] of FIELD_SETS[fieldFamily(kind)]) {
    const f = lay[id], v = vals[id];
    if (f.hidden || v == null || v === '') continue;
    const st = [f.px ? `font-size:${Number(f.px)}px` : '', f.weight ? `font-weight:${f.weight}` : '', f.color ? `color:${f.color}` : ''].filter(Boolean).join(';');
    (lines[f.line] ||= []).push([f.pos, `<span class="plc-fv" data-f="${id}"${st ? ` style="${st}"` : ''}>${esc(v)}</span>`]);
  }
  return Object.keys(lines).map(Number).sort((a, b) => a - b).map((n) => [n, lines[n].sort((a, b) => a[0] - b[0]).map(([, h]) => h).join('<span class="plc-fsep"> · </span>')]);
}
/** A row item's text from its fields: line 1 as the title, the others as the info lines. */
function rowFieldsHtml(own, vals) {
  return fieldLines('row', own, vals).map(([n, h], i) => (i === 0 ? `<div class="plc-t">${h}</div>` : `<div class="plc-s l${Math.min(4, n - 1)}">${h}</div>`)).join('');
}
/** A row item's field values (Plex items and upcoming-media / Sonarr-Radarr items alike). */
function rowVals(it, c) {
  const u = it.umc && it.umc.title ? it.umc : plexAsUmc(it), k = umcKeys(u, c);
  return { title: k.$title, eptitle: k.$episode, release: String(u.release || '').includes('$') ? umcLines(u, { line1_default: u.release }, c)[1] : k.$release,
    number: k.$number, rating: k.$rating, runtime: k.$runtime, genres: k.$genres, year: it.year || u.year || '', day: k.$day, date: k.$date, time: k.$time, studio: k.$studio };
}

/** What a flag can say about an item: [id, label, icon]. */
/** A movie's release types (Radarr), as the Coming Soon section can pick them. */
const REL_TYPES = [['cinema', 'In cinemas'], ['digital', 'Digital'], ['physical', 'Disc (Blu-ray / DVD)']];
const FACTS = [['premiere', 'Premiere', 'mdi:star-shooting-outline'], ['season', 'New season', 'mdi:numeric-1-box-multiple-outline'],
  ['finale', 'Finale', 'mdi:flag-checkered'], ['trailer', 'Trailer', 'mdi:movie-play-outline'], ['new', 'New', 'mdi:new-box']];
/** The facts that hold for an item ([id, label, icon]), in FACTS order, limited to the section's choice. */
function itemFacts(it, want) {
  const ev = it.ev || {}, fin = String(ev.finale || '');
  const has = { premiere: ev.premiere === 'series', season: ev.premiere === 'season', finale: !!fin, trailer: !!(it.trailer || it.trailer_key), new: !it.ev && !!it.flag };
  return FACTS.filter(([id]) => has[id] && want.includes(id))
    .map(([id, label, icon]) => [id, id === 'finale' && fin && fin !== 'true' ? `${fin[0].toUpperCase()}${fin.slice(1)} finale` : label, icon]);
}
/** A section's flags for an item: the corner / info icon (a flag set) or icons / labels for what it is; the trailer one plays it. */
function flagsHtml(it, st, ref, where = 'li') {
  if (!st.flag) return '';
  if (['icons', 'labels', 'both'].includes(st.flag_style)) {
    const f = itemFacts(it, st.flag_items);
    if (!f.length) return '';
    const look = st.flag_style === 'icons' ? 'icons' : 'labels';   // labels and both are pills
    const one = ([id, label, icon]) => {
      const ic = st.flag_style === 'labels' ? (id === 'trailer' ? '<ha-icon icon="mdi:play"></ha-icon>' : '') : `<ha-icon icon="${icon}"></ha-icon>`;
      const inner = `${ic}${st.flag_style === 'icons' ? '' : esc(label)}`;
      return id === 'trailer' ? `<span class="plc-flagi ${look} go" role="button" tabindex="0" data-trailerli="${esc(ref)}" title="Play the trailer">${inner}</span>`
        : `<span class="plc-flagi ${look}" title="${esc(label)}">${inner}</span>`;
    };
    const top = f.filter(([id]) => !st.flag_bottom.includes(id)), bot = f.filter(([id]) => st.flag_bottom.includes(id));
    const box = (list, cls) => (list.length ? `<span class="plc-facts ${where}${cls}" style="--plc-fact-px:${st.flag_px}px">${list.map(one).join('')}</span>` : '');
    return box(top, '') + box(bot, ' bot');
  }
  if (!it.flag) return '';
  const why = esc(it.flag_text || 'New'), bot = st.flag_pos === 'bottom' ? ' bot' : '';
  if (where === 'tile') return `<span class="plc-badge r${bot}" title="${why}">${esc(it.flag_text || 'New')}</span>`;
  return st.flag_style === 'info' ? `<ha-icon class="plc-li-info${bot}" icon="mdi:information-outline" title="${why}"></ha-icon>` : `<span class="plc-li-flag${bot}" title="${why}"></span>`;
}

/** Fanart text backdrop gradients: where the dark side is. */
const GRAD_DIRS = [['bottom', 'Bottom to top'], ['top', 'Top to bottom'], ['left', 'Left to right'], ['right', 'Right to left'], ['center', 'Center out'], ['edges', 'Out to center']];
/** The backdrop as a CSS background: dark at the chosen side, fading out over "reach" % of the image. */
function fanShade(l) {
  const a = Math.max(0, Math.min(100, Number(l.text_bg_opacity))) / 100, st = Math.max(0, Math.min(95, Number(l.text_bg_start) || 0));
  const r = Math.max(st + 5, Math.min(100, Number(l.text_bg_reach)));
  const c = (x) => `rgb(0 0 0 / ${Math.round(x * 1000) / 1000})`;
  const mid = Math.round(st + (r - st) * 0.45);
  const lin = (to) => `linear-gradient(to ${to}, ${c(a)} 0%, ${c(a)} ${st}%, ${c(a * 0.7)} ${mid}%, ${c(0)} ${r}%)`;
  switch (l.text_bg_dir) {
    case 'top': return lin('bottom');
    case 'left': return lin('right');
    case 'right': return lin('left');
    case 'center': return `radial-gradient(ellipse at center, ${c(a)} 0%, ${c(a)} ${st}%, ${c(a * 0.6)} ${mid}%, ${c(0)} ${r}%)`;
    case 'edges': return `radial-gradient(ellipse at center, ${c(0)} ${100 - r}%, ${c(a * 0.6)} ${100 - mid}%, ${c(a)} ${100 - st}%, ${c(a)} 100%)`;
    default: return lin('top');
  }
}
/** The box backdrop's fade (a mask): opaque from its dark side up to "start" %, then fading out. */
function boxMask(l) {
  const st = Math.max(0, Math.min(95, Number(l.box_start)));
  const lin = (to) => `linear-gradient(to ${to}, #000 ${st}%, transparent 100%)`;
  switch (l.box_dir) {
    case 'bottom': return lin('top');
    case 'top': return lin('bottom');
    case 'left': return lin('right');
    case 'right': return lin('left');
    case 'center': return `radial-gradient(closest-side, #000 ${st}%, transparent 100%)`;
    case 'edges': return `radial-gradient(closest-side, transparent ${100 - st}%, #000 100%)`;
    default: return 'none';
  }
}
/** The values a card has set for a kind on the screen it shows (no defaults): rows only change what was set. */
const lookOwn = (c, kind) => (c.looks || {})[`${kind}:${c._screen || 'tablet_landscape'}`] || {};
/** Row / grid look: CSS variables for what the look sets and the section doesn't (title → title, info → line 1, when → 2, meta → 3). */
function lookRowVars(own, s = {}) {
  const v = [], clean = (x) => String(x).replace(/[;{}<>"]/g, '');
  const map = [['title', 'title', 'title_px', 'title_color'], ['info', 'l1', 'l1_px', 'l1_color'], ['when', 'l2', 'l2_px', 'l2_color'], ['meta', 'l3', 'l3_px', 'l3_color'], ['extra', 'l4', 'l4_px', 'l4_color']];
  for (const [id, css, spx, scol] of map) {
    if (own[`${id}_px`] !== undefined && s[spx] === undefined) v.push(`--plc-${css}-px:${Number(own[`${id}_px`])}px`);
    if (own[`${id}_weight`] !== undefined) v.push(`--plc-${css}-w:${clean(own[`${id}_weight`])}`);
    if (own[`${id}_color`] && !s[scol]) v.push(`--plc-${css}-c:${clean(own[`${id}_color`])}`);
  }
  if (own.text_bg_opacity !== undefined) v.push(`--plc-fanbg-a:${Math.max(0, Math.min(100, Number(own.text_bg_opacity))) / 100}`);
  if (['text_bg_opacity', 'text_bg_dir', 'text_bg_reach', 'text_bg_start'].some((k) => own[k] !== undefined)) v.push(`--plc-fanbg:${fanShade({ ...LOOK_BASE, ...own })}`);
  if (own.text_bg_blur !== undefined) v.push(`--plc-fanbg-blur:${Number(own.text_bg_blur)}px`);
  if (own.box_dir !== undefined || own.box_start !== undefined) v.push(`--plc-boxmask:${boxMask({ ...LOOK_BASE, ...own })}`);
  if (own.fade_start !== undefined) v.push(`--plc-fade-s:${Number(own.fade_start)}%`);
  if (own.fade_width !== undefined) v.push(`--plc-fade-w:${Number(own.fade_width)}%`);
  if (own.fade_dist !== undefined) v.push(`--plc-fade-d:${Number(own.fade_dist)}%`);
  return v.join(';');
}
function lookRowClasses(own) {
  const l = { ...lookBase('rows'), ...own };
  return [l.border ? 'lk-bordered' : '', l.text_bg !== 'gradient' ? `lk-tbg-${l.text_bg}` : '', l.type_icon ? 'lk-type' : '', l.status ? '' : 'lk-nostatus',
    ...LOOK_LINES.filter(([id]) => !l[`${id}_show`]).map(([id]) => `lk-hide-${id}`)].filter(Boolean);
}
function applyLook(el, own, s = {}) {
  if (!el) return;
  [...el.classList].filter((x) => x.startsWith('lk-')).forEach((x) => el.classList.remove(x));
  lookRowClasses(own).forEach((x) => el.classList.add(x));
  const prev = new Set((el.dataset.lkv || '').split(';').filter(Boolean));
  const base = (el.getAttribute('style') || '').split(';').map((x) => x.trim()).filter((x) => x && !prev.has(x));
  const add = lookRowVars(own, s);
  el.dataset.lkv = add;
  el.setAttribute('style', [...base, ...add.split(';').filter(Boolean)].join(';'));
}

/** CSS variables for a look (sizes, weights, colours of each line). */
function lookVars(l) {
  return LOOK_LINES.map(([id]) => `--li-${id}-px:${Number(l[`${id}_px`])}px;--li-${id}-w:${esc(String(l[`${id}_weight`]))};${l[`${id}_color`] ? `--li-${id}-c:${String(l[`${id}_color`]).replace(/[;{}<>"]/g, '')};` : ''}`).join('');
}

const HOME_SPACING = Object.fromEntries(SCREENS.flatMap(([sc]) => [[`home_fill_${sc}`, true], [`home_mt_${sc}`, 0], [`home_rgap_${sc}`, 20], [`home_mb_${sc}`, 8]]));
const DEFAULTS = {
  ...SCREEN_DEFAULTS,
  ...HOME_SPACING,
  page_style: 'standard',
  title: 'Plex',
  layout: 'auto',
  tv_picker: 'chips',
  tv_label: 'both',          // the TV picker shows: icon | both (icon and name) | name
  tv_indicator: 'cast',      // the icon: cast (cast / cast-off, coloured by the TV's state) | dot (the status dot)
  tv_np_tap: true,           // tapping the icon makes the page that TV's and opens its Now playing
  filters_mode: 'auto',
  phone_header: false,
  phone_compact: true,
  phone_tabs: 'tabs',
  swipe_tabs: false,
  hide_on_scroll: false,
  scale: 100,
  after_play: 'nowplaying',
  phone_across: 3,
  library_view: 'grid',
  jump_bar: true,
  remember_view: true,
  recent_searches: true,
  up_next: true,
  up_next_secs: 120,
  up_next_autoplay: false,
  across: 6,
  search_width: 280,
  client_choice: 'card',
  tap_action: 'details',
  start_tab: 'home',
  surprise: true,
  popup_target: true,
  local_app: 'auto',
  popup_timeout: 30,
  surprise_style: 'icon',
  surprise_icon: 'mdi:auto-fix',
  surprise_label: 'Surprise me',
  surprise_countdown: true,
  surprise_countdown_s: 10,
  lock: false,
  now_playing: 'auto',
  watching_tvs: 'all',
  stagger_rotate: false,
  full_motion: true,
  hold_play: true,
  hold_ms: 1500,
  hold_mark_ms: 1500,       // Mark watched / unwatched (0: a tap, then confirm)
  av_hold_ms: 3000,         // the Activity button: hold this long to power the room on (0: a tap, then confirm)
  av_off_ms: 5000,          // … and this long to power it off
  hold_markall_ms: 2000,    // a show's Mark all watched / unwatched (0: a tap, then confirm)
  np_power: false,
  watching_apps: true,
  watched_pct: 95,
  watching_resume: 'keep',
  watching_forget_h: 12,
  watching_resume_apps: false,
  watching_icon: true,
  watching_chevron: true,
  watching_chevron_pos: 'right',
  watching_chevron_px: 0,
  watching_chevron_weight: '',
  np_auto_open: false,
  remote_hold_ms: 2000,     // Showtime Remote: how long a button is held (volume up / down never need it)
  remote_skip: 10,          // its skip buttons, s (10 | 30 | 'both': −30 −10 ▶ +10 +30)
  remote_power: 'off',      // a System power button: off | top (next to the title) | bottom (the bottom row); holds as av_hold_ms / av_off_ms
  remote_demo_picker: 'dropdown',   // the Demos pane's collections: dropdown | chips
  remote_demo_builder: true,        // the Demos pane's Demo builder button (admins)
  remote_auto_open: false,  // opens by itself remote_auto_s after a title starts
  remote_auto_s: 10,
  remote_blackout: true,    // the screen goes black when not used; the first tap only wakes it
  remote_blackout_s: 30,
  remote_blackout_style: 'black',   // black | clock (a dim clock that drifts)
  remote_keep_awake: true,  // the browser's Wake Lock while it's open (HTTPS only)
  remote_font: 'card',      // card | condensed (the big text)
  remote_idle_title: '',
  remote_lights_popup: false,   // false: the lighting buttons on the remote itself; true: a Lighting button opens them
  remote_label_px: 30,      // remote button text
  remote_sub_px: 15,        // its second line
  remote_icon_px: 40,       // button icons (the skips scale from it; Play / Pause keeps its size)
  remote_title_px: 60,      // the title; Ends at 0.8 of it
  np_volume: true,          // Now playing: volume buttons
  np_volume_style: 'rocker',   // rocker (− level +) | fill (the rocker shaded to the level) | buttons (the old three)
  np_volume_drag: false,    // fill: drag across it to set the volume
  np_play_center: true,     // Play / Pause in the middle of the skip buttons (Stop, Home and volume on their own row)
  np_scale: 100,            // Now playing control buttons, %
  np_play_scale: 120,       // the Play / Pause button on top of that, %
  np_auto_close: true,      // Now playing closes when nothing plays or is paused, after a countdown you can cancel
  np_close_s: 5,
  watching_home: true,
  watching_cal: true,
  watching_lib: true,
  watching_coll_home: false,
  watching_coll_cal: false,
  watching_coll_lib: false,
  watching_collapsed_home: false,
  watching_collapsed_cal: false,
  watching_collapsed_lib: false,
  stagger_gap: 3,
  cycle_chip_icon: true,      // the Cycle chip: its icon / its label (at least one shows)
  cycle_chip_label: false,
  kind_chip_icon: false,      // the Movies / TV chips: icon / label (at least one shows)
  kind_chip_label: true,
  calendar: true,
  calendar_view: 'month',
  week_start: 'mon',
  calendar_max: 4,
  show_title: true,
  panel_when: 'always',
  fit_screen: true,
  screen_offset: 80,
  image_style: 'poster',
  max: 12,
  date: 'mm/dd',
  clock: '12',
  title_size: 14,
  line_size: 12,
  header_size: 20,
  section_size: 12,
  card_padding: 14,
  card_radius: 12,
  card_border_width: 1,
  card_shadow: 'theme',
  poster_width: 130,
  corner_radius: 10,
  box_shadows: true,
  text_shadows: false,
  flag: true,
};
// ------------------------------------------------------------------------------------------- helpers

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function colorMode(cur) {
  cur = cur == null ? '' : String(cur);
  if (cur === '') return 'default';
  if (/^#[0-9a-fA-F]{3,8}$/.test(cur)) return 'custom';
  if (/^var\(/.test(cur) && THEME_COLORS.some(([v]) => v === cur)) return 'theme';
  return 'css';
}


/** Merge defaults; keep only known shapes. Idempotent: normalize(normalize(c)) equals normalize(c). */
/** 2026.11.15.23: the phone preset and the scattered phone options become the Phone panel (phone_* keys). */
function migratePhone(c) {
  const put = (k, v) => { if (c[k] === undefined && v !== undefined) c[k] = v; };
  if ('phone_preset' in c) {
    if (c.phone_preset) {   // with the preset on, the card's own settings won (2026.11.15.22): keep that
      if (c.slim_position !== undefined) put('phone_slim_position', c.slim_position);
      if (c.now_playing === 'off') put('phone_now_playing', 'off');
      if (c.filters_mode === 'inline') put('phone_filters', 'inline');
      if ((Array.isArray(c.header) || c.tv_picker === 'dropdown') && c.phone_header === undefined && c.phone_compact === undefined) put('phone_header_mode', 'tablet');
    }
    delete c.phone_preset;
  }
  for (const o of ['portrait', 'landscape']) {
    if (c[`preset_${o}_scale`] !== undefined) put(`phone_${o}_scale`, Number(c[`preset_${o}_scale`]));
    if (c[`preset_${o}_across`] !== undefined) put(`phone_${o}_across`, Number(c[`preset_${o}_across`]));
    if (c.phone_across !== undefined) put(`phone_${o}_across`, Number(c.phone_across));
    if (c.phone_tabs !== undefined) put(`phone_${o}_tabs`, c.phone_tabs);
    delete c[`preset_${o}_scale`]; delete c[`preset_${o}_across`];
  }
  if (c.phone_header === true) put('phone_header_mode', 'own');
  else if (c.phone_compact === false) put('phone_header_mode', 'tablet');
  if (c.hide_on_scroll !== undefined) put('phone_hide_on_scroll', !!c.hide_on_scroll);
  for (const k of ['phone_across', 'phone_tabs', 'phone_header', 'phone_compact', 'hide_on_scroll']) delete c[k];
}

/** 2026.11.15.25: every display setting is per screen. Card-wide and phone-wide keys fill the screens they applied to. */
function migrateScreens(c) {
  const put = (sc, k, v) => { if (v !== undefined && c[`${sc}_${k}`] === undefined) c[`${sc}_${k}`] = v; };
  const tablets = ['tablet_landscape', 'tablet_portrait'], phones = ['phone_portrait', 'phone_landscape'], all = [...tablets, ...phones];
  for (const sc of tablets) {
    if (c.scale !== undefined) put(sc, 'scale', Number(c.scale));
    if (c.library_view !== undefined) put(sc, 'view', c.library_view);
    if (c.max !== undefined) put(sc, 'across', Number(c.max));
    if (c.tv_picker !== undefined) put(sc, 'tvs', c.tv_picker);
    if (c.filters_mode === 'popover' || c.filters_mode === 'inline') put(sc, 'filters', c.filters_mode);
    if (['panel', 'slim', 'off'].includes(c.now_playing)) put(sc, 'now_playing', c.now_playing);
    if (c.slim_position !== undefined) put(sc, 'slim_position', c.slim_position);
  }
  if (c.tv_picker === 'hidden') for (const sc of phones) put(sc, 'tvs', 'hidden');
  if (c.now_playing === 'off') for (const sc of phones) put(sc, 'now_playing', 'off');
  for (const sc of phones) {
    const mode = c.phone_header_mode;
    if (mode === 'tablet') { put(sc, 'header', 'main'); put(sc, 'search', 'field'); put(sc, 'tvs', c.tv_picker === 'dropdown' ? 'dropdown' : 'chips'); }
    else if (mode === 'own') { put(sc, 'header', 'own'); if (Array.isArray(c.header_phone) && !Array.isArray(c[`header_${sc}`])) c[`header_${sc}`] = c.header_phone; }
    if (c.phone_filters !== undefined) put(sc, 'filters', c.phone_filters);
    if (c.phone_view !== undefined) put(sc, 'view', c.phone_view);
    if (c.phone_now_playing !== undefined) put(sc, 'now_playing', c.phone_now_playing);
    if (c.phone_slim_position !== undefined) put(sc, 'slim_position', c.phone_slim_position);
    if (c.phone_hide_on_scroll !== undefined) put(sc, 'hide', !!c.phone_hide_on_scroll);
    if (c.swipe_tabs !== undefined) put(sc, 'swipe', !!c.swipe_tabs);
  }
  void all;
  for (const [sc] of SCREENS) for (const x of ['tabs', 'tvs']) if (c[`${sc}_${x}`] === 'dropdown') c[`${sc}_${x}`] = 'chip';
  for (const [sc] of SCREENS) if (c[`${sc}_filters`] === 'inline') c[`${sc}_filters`] = 'layout';   // 2026.11.16.38
  for (const [sc] of SCREENS) {   // 2026.11.16.42: the slim bar is gone (Watching now opens the controls)
    if (c[`${sc}_now_playing`] === 'slim') c[`${sc}_now_playing`] = 'off';
    delete c[`${sc}_slim_position`];
  }
  for (const [sc] of SCREENS) {   // 2026.11.15.28: the bottom tab bar is the page menu in the footer
    if (c[`${sc}_tabs`] !== 'bottom') continue;
    const list = legacyScreenList(c, sc).map((h) => (h.id === 'tabs' ? { ...h, section: 'footer', row: 1, align: 'center', hidden: undefined } : h));
    c[`header_${sc}`] = list.map((h) => Object.fromEntries(Object.entries(h).filter(([, v]) => v !== undefined)));
    c[`${sc}_header`] = 'own';
    c[`${sc}_tabs`] = 'tabs';
  }   // 2026.11.15.26: dropdowns → chip + menu
  delete c.slim_controls;
  if ('filter_chips' in c) {   // 2026.11.16.44: "Show the active filters as chips" is the Active filters item (its eye)
    if (c.filter_chips) {
      const show = (list) => list.map((h) => (h.id === 'achips' ? (({ hidden, ...rest }) => (void hidden, rest))(h) : h));
      c.header = show(headerLayout(c));
      for (const [sc] of SCREENS) {
        const mode = c[`${sc}_header`] ?? SCREEN_DEFAULTS[`${sc}_header`];
        if (mode === 'one_row' && !Array.isArray(c[`header_${sc}`])) { c[`${sc}_header`] = 'own'; c[`header_${sc}`] = show(DEFAULT_HEADER_PHONE.map((h) => ({ ...h }))); }
        else if (Array.isArray(c[`header_${sc}`])) c[`header_${sc}`] = show(legacyScreenList(c, sc));
      }
    }
    delete c.filter_chips;
  }
  for (const [sc, name] of SCREENS) {   // 2026.11.16.45: "Custom for this screen" lists become named, saved layouts
    if (c[`${sc}_header`] !== 'own' && !Array.isArray(c[`header_${sc}`])) continue;
    const compact = sc.startsWith('phone');
    const items = Array.isArray(c[`header_${sc}`]) ? c[`header_${sc}`] : (compact ? DEFAULT_HEADER_PHONE : DEFAULT_HEADER).map((h) => ({ ...h }));
    if (c[`${sc}_header`] === 'own') {
      const layouts = { ...(c.layouts || {}) };
      let id = sc;
      for (let i = 2; layouts[id]; i++) id = `${sc}_${i}`;
      layouts[id] = { name, base: compact ? 'compact' : 'standard', items };
      c.layouts = layouts;
      c[`${sc}_header`] = `lay:${id}`;
    }
    delete c[`header_${sc}`];
  }
  for (const k of ['scale', 'library_view', 'max', 'tv_picker', 'filters_mode', 'now_playing', 'slim_position', 'phone_header_mode', 'header_phone', 'phone_filters',
    'phone_view', 'phone_now_playing', 'phone_slim_position', 'phone_hide_on_scroll', 'swipe_tabs', 'poster_width', 'panel_when']) delete c[k];
}

/** 2026.11.17.71: Watching now gets Show / Collapsible / Start collapsed per page (Home, Calendar, Library). */
function migrateWatching(c) {
  if (c.watching_libraries === false) { c.watching_cal ??= false; c.watching_lib ??= false; }
  delete c.watching_libraries;
  if (c.watching_collapsible) for (const pg of WATCH_PAGES) c[`watching_coll_${pg}`] ??= true;
  delete c.watching_collapsible;
  if (c.watching_collapsed_lib && c.watching_collapsed_cal === undefined) c.watching_collapsed_cal = true;
}
const WATCH_PAGES = ['home', 'cal', 'lib'];
/** The page Watching now is on: home / cal / lib. */
const watchPage = (tab) => (tab === 'home' ? 'home' : tab === 'calendar' ? 'cal' : 'lib');
/** Whether Watching now shows on a page (Home also follows the Home order's visibility). */
const watchOn = (c, pg) => !!cfg(c, `watching_${pg}`) && (pg !== 'home' || homeVisible(c, 'watching'));

/** 2026.11.24: heights in px became Size (% of the automatic size): a list from 150 px, the banner from 260 px, a
 *  poster row from 240 px (fanart from 135 px); "every section" heights the same, as for posters. */
function migrateHeights(c) {
  const pct = (v, base) => Math.max(50, Math.min(150, Math.round(Number(v) / base * 100)));
  if (c.home_style && typeof c.home_style === 'object') {   // older cards kept a row's look in home_style
    const hs = {};
    for (const [id, o] of Object.entries(c.home_style)) {
      if (!o || typeof o !== 'object' || o.item_h === undefined) { hs[id] = o; continue; }
      const { item_h: h, ...rest } = o;
      hs[id] = rest.size === undefined && Number(h) ? { ...rest, size: pct(h, rest.layout === 'list' ? 150 : 240) } : rest;
    }
    c.home_style = hs;
  }
  if (c.sec_styles && typeof c.sec_styles === 'object') {
    const out = {};
    for (const [k, o] of Object.entries(c.sec_styles)) {
      if (!o || typeof o !== 'object' || o.item_h === undefined) { out[k] = o; continue; }
      const [id, sc] = k.split(':'), img = c.looks?.[k]?.image || o.image;
      const base = id === 'continue' && (o.layout || (String(sc).startsWith('phone') ? 'row' : 'banner')) === 'banner' ? 260
        : o.layout === 'list' ? 150 : ['fanart', 'fade'].includes(img) ? 135 : 240;
      const { item_h: h, ...rest } = o;
      out[k] = rest.size === undefined && Number(h) ? { ...rest, size: pct(h, base) } : rest;
    }
    c.sec_styles = out;
  }
  for (const k of Object.keys(c)) {
    const m = /^home_item_h_(.+)$/.exec(k);
    if (!m) continue;
    if (Number(c[k]) && c[`home_size_${m[1]}`] === undefined) c[`home_size_${m[1]}`] = pct(c[k], 240);
    delete c[k];
  }
}
function normalizeConfig(raw) {
  const c = { ...(raw || {}) };
  migrateHeights(c);
  delete c.type;
  for (const k of ['title_size', 'line_size']) if (typeof c[k] === 'string') c[k] = SIZE_PX[k][c[k]] ?? DEFAULTS[k];
  const hidden = new Set(Array.isArray(c.home_hidden) ? c.home_hidden : []);
  for (const [id] of HOME_BUILTIN) { if (c[`show_${id}`] === false) hidden.add(id); delete c[`show_${id}`]; }
  c.home_hidden = [...hidden];
  migratePhone(c);
  migrateWatching(c);
  cleanLooks(c);
  migrateScreens(c);
  for (const [k, v] of Object.entries(DEFAULTS)) if (c[k] === v) delete c[k];
  for (const k of Object.keys(c)) if (c[k] === '' || c[k] == null) delete c[k];
  if (Array.isArray(c.home_rows)) {
    c.home_rows = c.home_rows.filter((r) => r && r.sensor).map((r) => (r.title ? { sensor: r.sensor, title: r.title } : { sensor: r.sensor }));
    if (!c.home_rows.length) delete c.home_rows;
  } else delete c.home_rows;
  if (Array.isArray(c.home_rows) && c.home_rows.length) {   // 2026.11.14.11: sensor rows become Coming Soon / Recently Added sections
    const extra = Array.isArray(c.home_extra) ? [...c.home_extra] : [];
    const style = { ...(c.home_style || {}) };
    const swap = (list, from, to) => (Array.isArray(list) ? list.map((x) => (x === from ? to : x)) : list);
    for (const r of c.home_rows) {
      if (!r?.sensor) continue;
      const recent = /recently_added/i.test(r.sensor), pre = recent ? 'recent' : 'soon';
      let n = 2; while (extra.some((x) => x.id === `${pre}-${n}`)) n += 1;
      const id = `${pre}-${n}`, old = `row:${r.sensor}`;
      extra.push({ id, type: recent ? 'recent' : 'upcoming' });
      style[id] = { ...(style[old] || {}), ...(recent ? { source: r.sensor } : { sensors: [r.sensor] }), ...(r.title ? { title: r.title } : {}) };
      delete style[old];
      c.home_order = swap(c.home_order, old, id);
      c.home_hidden = swap(c.home_hidden, old, id);
    }
    c.home_extra = extra; c.home_style = style;
  }
  delete c.home_rows;
  if (Array.isArray(c.home_extra)) {
    const ids = new Set();
    c.home_extra = c.home_extra.filter((e) => e && /^(recent|soon|hub)-\d+$/.test(e.id) && ['recent', 'upcoming', 'plexhub'].includes(e.type) && !ids.has(e.id) && ids.add(e.id))
      .map((e) => ({ id: e.id, type: e.type }));
    if (!c.home_extra.length) delete c.home_extra;
  } else delete c.home_extra;
  if (c.home_style && typeof c.home_style === 'object') {
    const o = Object.fromEntries(Object.entries(c.home_style).map(([k, v]) => [k, cleanSecStyle(v)]).filter(([, v]) => Object.keys(v).length));
    if (Object.keys(o).length) c.home_style = o; else delete c.home_style;
  } else delete c.home_style;
  splitSecStyles(c);
  for (const k of ['libraries', 'tvs', 'home_cards', 'home_hidden', 'tab_order']) if (!Array.isArray(c[k]) || !c[k].length) delete c[k];
  if (Array.isArray(c.header)) {
    const h = headerLayout(c);
    if (JSON.stringify(h) === JSON.stringify(DEFAULT_HEADER)) delete c.header; else c.header = h;
  } else delete c.header;
  if (c.layouts && typeof c.layouts === 'object') {
    const out = {};
    for (const [id, l] of Object.entries(c.layouts)) {
      if (!/^[a-z0-9_-]{1,40}$/.test(id) || !l || typeof l !== 'object') continue;
      const base = l.base === 'compact' ? 'compact' : 'standard';
      out[id] = { name: String(l.name || id).slice(0, 60), base, items: layoutItems({ layouts: { [id]: { base, items: Array.isArray(l.items) ? l.items : [] } } }, `lay:${id}`) };
    }
    if (Object.keys(out).length) c.layouts = out; else delete c.layouts;
  } else delete c.layouts;
  for (const [sc] of SCREENS) {
    const v = c[`${sc}_header`];
    if (typeof v === 'string' && v.startsWith('lay:') && !c.layouts?.[v.slice(4)]) delete c[`${sc}_header`];
    else if (v !== undefined && !['main', 'one_row'].includes(v) && !(typeof v === 'string' && v.startsWith('lay:'))) delete c[`${sc}_header`];
  }
  { if (c.page_presets && typeof c.page_presets === 'object') {
      const out = {};
      for (const [id, sp] of Object.entries(c.page_presets)) {
        if (!/^[a-z0-9_-]{1,40}$/.test(id) || !sp || typeof sp !== 'object') continue;
        const groups = (Array.isArray(sp.groups) ? sp.groups : []).filter((g) => PAGE_GROUPS.some(([x]) => x === g));
        const allowed = new Set(PAGE_GROUPS.filter(([g]) => groups.includes(g)).flatMap(([, , k]) => k));
        const values = Object.fromEntries(Object.entries(sp.values || {}).filter(([k, v]) => allowed.has(k) && v !== '' && v != null)
          .map(([k, v]) => [k, COLOR_DEFS[k] ? String(v).replace(/[;{}<>]/g, '') : v]));
        out[id] = { name: String(sp.name || id).slice(0, 60), base: PAGE_PRESETS[sp.base] ? sp.base : 'standard', groups, values };
      }
      if (Object.keys(out).length) c.page_presets = out; else delete c.page_presets;
    } else delete c.page_presets;
    if (c.page_style && !PAGE_PRESETS[c.page_style] && !savedPreset(c)) delete c.page_style;
    const pre = presetLook(c);
    if ('page_active' in c) {   // 2026.11.15.33: "current page marked by" → underline / glow groups
      if (c.page_active === 'underline') c.page_underline = true;
      if (c.page_active === 'glow') c.page_glow = 'active';
      delete c.page_active;
    }
    if (!Array.isArray(c.page_groups)) c.page_groups = PAGE_GROUPS.filter(([, , keys]) => keys.some((k) => c[k] !== undefined && c[k] !== '')).map(([g]) => g);
    const on = new Set(c.page_groups.filter((g) => PAGE_GROUPS.some(([x]) => x === g)));
    c.page_groups = PAGE_GROUPS.map(([g]) => g).filter((g) => on.has(g));
    for (const [g, , keys] of PAGE_GROUPS) for (const k of keys) if (!on.has(g) || c[k] === '' || c[k] == null || c[k] === pre[k]) delete c[k];
    if (!c.page_groups.length) delete c.page_groups;
    if (c.page_icons && typeof c.page_icons === 'object') {
      const o = Object.fromEntries(Object.entries(c.page_icons).filter(([k, v]) => k && typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.trim()]));
      if (Object.keys(o).length) c.page_icons = o; else delete c.page_icons;
    } else delete c.page_icons; }
  if (c.tv_icons && typeof c.tv_icons === 'object') {
    const o = Object.fromEntries(Object.entries(c.tv_icons).filter(([k, v]) => k && typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.trim()]));
    if (Object.keys(o).length) c.tv_icons = o; else delete c.tv_icons;
  } else delete c.tv_icons;
  // Showtime Remote: it controls the page's TV. The buttons that differ per TV (lighting, Intermission, End show, more
  // buttons) are kept per TV in remote_tvs; the old single setup becomes the TV the remote used to control (remote_tv).
  if (typeof c.remote_tv === 'string' && c.remote_tv && !c.remote_tvs && RM_PER_TV.some((k) => c[k] !== undefined)) {
    c.remote_tvs = { [c.remote_tv]: Object.fromEntries(RM_PER_TV.filter((k) => c[k] !== undefined).map((k) => [k, c[k]])) };
    for (const k of RM_PER_TV) delete c[k];
  }
  delete c.remote_tv;
  if (c.remote_tvs && typeof c.remote_tvs === 'object' && !Array.isArray(c.remote_tvs)) {
    const o = {};
    for (const [id, b] of Object.entries(c.remote_tvs)) {
      if (!id || !b || typeof b !== 'object') continue;
      const bb = Object.fromEntries(RM_PER_TV.filter((k) => b[k] !== undefined && b[k] !== null).map((k) => [k, b[k]]));
      o[id] = bb;   // an empty block is kept: that TV has its own (empty) setup, not the shared one
    }
    if (Object.keys(o).length) c.remote_tvs = o; else delete c.remote_tvs;
  } else delete c.remote_tvs;
  if (Array.isArray(c.home_order) || Array.isArray(c.home_hidden)) {   // 2026.11.16.50: Home order / visibility are per screen type
    for (const [sc] of SCREENS) {
      if (Array.isArray(c.home_order) && c.home_order.length && !Array.isArray(c[`home_order_${sc}`])) c[`home_order_${sc}`] = [...c.home_order];
      if (Array.isArray(c.home_hidden) && c.home_hidden.length && !Array.isArray(c[`home_hidden_${sc}`])) c[`home_hidden_${sc}`] = [...c.home_hidden];
    }
    delete c.home_order; delete c.home_hidden;
  }
  for (const [sc] of SCREENS) {
    const all = homeSections(c).map(([id]) => id), ok = new Set(all);
    const o = `home_order_${sc}`, h = `home_hidden_${sc}`;
    if (Array.isArray(c[o])) {
      const order = homeOrder({ ...c, home_order: c[o] });
      if (JSON.stringify(order) === JSON.stringify(all)) delete c[o]; else c[o] = order;
    } else delete c[o];
    if (Array.isArray(c[h])) { const v = [...new Set(c[h].filter((id) => ok.has(id)))]; if (v.length) c[h] = v; else delete c[h]; } else delete c[h];
    const lk = `home_layout_${sc}`;   // Content Layout rows
    if (Array.isArray(c[lk])) {
      const seen = new Set();
      const rows = c[lk].map((r) => (Array.isArray(r) ? { ids: r } : r && typeof r === 'object' && Array.isArray(r.items) ? { ids: r.items, master: r.match === false ? 'none' : r.master } : null))
        .filter(Boolean).map((r) => ({ ...r, ids: r.ids.filter((id) => typeof id === 'string' && ok.has(id) && !seen.has(id) && seen.add(id)) }))
        .map((r) => ({ ...r, master: r.master === 'none' || r.ids.includes(r.master) ? r.master : undefined }));
      const packed = packRows(rows);
      if (packed.length) c[lk] = packed; else delete c[lk];
    } else delete c[lk];
  }
  if (Array.isArray(c.home_order)) {
    const order = homeOrder(c);
    if (JSON.stringify(order) === JSON.stringify(homeSections(c).map(([id]) => id))) delete c.home_order; else c.home_order = order;
  } else delete c.home_order;
  return c;
}
const cfg = (c, k) => (c[k] !== undefined ? c[k] : DEFAULTS[k]);

/** The header items in order, each { id, section, row, align, hidden? }; unknown ids dropped, missing ones added. */
/** Old configs: the list a screen showed before saved layouts (its own header_<screen>, Compact, or the shared one). */
function legacyScreenList(c, sc) {
  const compact = sc.startsWith('phone');
  if (Array.isArray(c[`header_${sc}`])) return layoutItems({ layouts: { t: { base: compact ? 'compact' : 'standard', items: c[`header_${sc}`] } } }, 'lay:t');
  const mode = c[`${sc}_header`] ?? SCREEN_DEFAULTS[`${sc}_header`];
  if (mode === 'own') return (compact ? DEFAULT_HEADER_PHONE : DEFAULT_HEADER).map((h) => ({ ...h }));
  return layoutItems(c, mode === 'one_row' ? 'one_row' : 'main');
}
/** The controls layout a screen uses: 'main' (Standard), 'one_row' (Compact, built in) or 'lay:<id>' (a saved layout). */
function layoutKeyFor(c, screen) {
  const k = screen ? String(cfg(c, `${screen}_header`) || 'main') : 'main';
  if (k.startsWith('lay:')) return c.layouts?.[k.slice(4)] ? k : 'main';
  return k === 'one_row' ? 'one_row' : 'main';
}
function headerLayout(c, screen = null) { return layoutItems(c, layoutKeyFor(c, screen), screen); }
/** The items of a controls layout, complete and in order (missing items added from its defaults). */
function layoutItems(c, key = 'main', screen = null) {
  const saved = String(key).startsWith('lay:') ? c.layouts?.[String(key).slice(4)] : null;
  const list = saved ? saved.items : key === 'one_row' ? null : c.header;
  const defs = key === 'one_row' || saved?.base === 'compact' ? DEFAULT_HEADER_PHONE
    : key === 'main' && screen === 'tablet_portrait' && !Array.isArray(c.header) ? DEFAULT_HEADER_TP : DEFAULT_HEADER;
  const known = new Set(HEADER_ITEMS.map(([id]) => id));
  const seen = new Set();
  const out = [];
  // 2026.11.16.38: "filters" (All / Unwatched) and "more" (genre / decade / rating / length) are separate items now
  const items = (Array.isArray(list) ? list : []).flatMap((h) => (h?.id === 'filters' ? [{ ...h, id: 'watched' }, { ...h, id: 'filterbtn' }]
    : h?.id === 'more' ? ['genre', 'decade', 'rating', 'length'].map((id) => ({ ...h, id })) : [h]));
  for (const h of items) {
    if (!h || !known.has(h.id) || seen.has(h.id)) continue;
    seen.add(h.id);
    const d = defs.find((x) => x.id === h.id);
    const sec = PLACES.includes(h.section) && (h.section !== 'popover' || FILTER_IDS.has(h.id)) ? h.section : 'library';
    const styles = ITEM_STYLES[h.id], style = styles && styles.some(([v]) => v === h.style) && h.style !== styles[0][0] ? h.style : null;
    out.push({ id: h.id, section: sec, row: [1, 2, 3].includes(Number(h.row)) ? Number(h.row) : d.row,
      align: ALIGNS.includes(h.align) ? h.align : d.align, ...(style ? { style } : {}), ...(h.hidden ? { hidden: true } : {}) });
  }
  for (const d of defs) if (!seen.has(d.id)) out.push({ ...d });
  return out;
}

// Per-section look (Recently added and each sensor row): stored sparse in home_style[<section id>].
const SEC_KEYS = { library: 'str', hub: 'str', fade_ms: 'num', show: 'num', phone_show: 'num', scroll: 'bool', total: 'num', auto: ['off', 'scroll', 'fade'], speed: 'num', sensors: 'list', source: 'str', kind: ['movie', 'show', 'both'], chips: 'bool', cycle_mode: ['scroll', 'fade'], cycle_chip: 'bool', banner_img: ['left', 'top'], img_pos: ['top', 'center', 'bottom'], chips_pos: ['left', 'center', 'right'], cycle_pos: ['left', 'center', 'right'], viewall_pos: ['left', 'center', 'right'], title_pos: ['left', 'center', 'right'], view_all: 'bool', title: 'str', show_title: 'bool', head_style: ['caps', 'plain'],
  show_count: 'bool', show_icon: 'bool', divider: 'bool', divider_color: 'str', size: 'num', width: 'num', l1_px: 'num', l2_px: 'num', l3_px: 'num', l4_px: 'num',
  l1_color: 'str', l2_color: 'str', l3_color: 'str', l4_color: 'str', layout: ['row', 'list', 'banner'], scroll_dir: ['left', 'right', 'up', 'down'], image: ['poster', 'fanart'], collapsible: 'bool', collapsed: 'bool', icon: 'str', max: 'num',
  radius: 'num', title_px: 'num', line_px: 'num', list_w: 'num', title_color: 'str', line_color: 'str', flag_color: 'str', item_bg: 'str',
  border_color: 'str', flag: 'bool', flag_style: ['corner', 'info', 'icons', 'labels', 'both'], flag_items: 'words', flag_bottom: 'words', flag_pos: ['top', 'bottom'], flag_px: 'num', releases: 'words',
  count_pos: ['title', 'viewall', 'right'] };
/** A Home row's settings shared by every screen type: what the row is (its source). Everything else is per screen. */
const SEC_SHARED = new Set(['source', 'sensors', 'library', 'hub', 'releases']);
/** 2026.11.16.53: rows' settings become screen profiles (sec_styles['<id>:<screen>']); only the source stays in home_style. */
function splitSecStyles(c) {
  const ids = new Set(homeSections(c).map(([id]) => id));
  const out = {};
  for (const [k, v] of Object.entries(c.sec_styles && typeof c.sec_styles === 'object' ? c.sec_styles : {})) {
    const [id, sc] = String(k).split(':');
    if (!ids.has(id) || !SCREENS.some(([x]) => x === sc)) continue;
    const o = cleanSecStyle(v); for (const x of SEC_SHARED) delete o[x];
    if (Object.keys(o).length) out[k] = o;
  }
  for (const [id, st] of Object.entries(c.home_style || {})) {
    const rest = Object.fromEntries(Object.entries(st).filter(([k]) => !SEC_SHARED.has(k)));
    if (!Object.keys(rest).length) continue;
    for (const [sc] of SCREENS) {
      const phone = sc.startsWith('phone'), r = { ...rest };
      if (phone) { if (r.phone_show !== undefined) r.show = r.phone_show; else delete r.show; delete r.max; }
      delete r.phone_show;
      const k = `${id}:${sc}`, o = { ...r, ...(out[k] || {}) };
      if (Object.keys(o).length) out[k] = o;
    }
    c.home_style[id] = Object.fromEntries(Object.entries(st).filter(([k]) => SEC_SHARED.has(k)));
    if (!Object.keys(c.home_style[id]).length) delete c.home_style[id];
  }
  if (c.home_style && !Object.keys(c.home_style).length) delete c.home_style;
  // 2026.11.16.54: Text Attributes (title / line size and colour) merged into Text Lines
  let moved = false;
  for (const [k, o] of Object.entries(out)) {
    const m = {};
    if (o.title_px !== undefined) m.title_px = o.title_px;
    if (o.title_color) m.title_color = o.title_color;
    for (const id of ['info', 'when', 'meta', 'extra']) { if (o.line_px !== undefined) m[`${id}_px`] = o.line_px; if (o.line_color) m[`${id}_color`] = o.line_color; }
    for (const x of ['title_px', 'title_color', 'line_px', 'line_color']) delete o[x];
    if (!Object.keys(o).length) delete out[k];
    if (!Object.keys(m).length) continue;
    const looks = { ...(c.looks || {}) }; looks[k] = { ...m, ...(looks[k] || {}) }; c.looks = looks; moved = true;
  }
  if (moved) cleanLooks(c);
  if (Object.keys(out).length) c.sec_styles = out; else delete c.sec_styles;
}
function cleanSecStyle(o) {
  const out = {};
  for (const [k, kind] of Object.entries(SEC_KEYS)) {
    const v = o?.[k];
    if (v === undefined || v === null || v === '') continue;
    if (kind === 'list') { const l = (Array.isArray(v) ? v : []).map(String).filter((x) => /^sensor\.[a-z0-9_]+$/.test(x)); if (l.length) out[k] = [...new Set(l)]; continue; }
    if (kind === 'words') { if (Array.isArray(v)) out[k] = [...new Set(v.map(String).filter((x) => /^[a-z_]{1,20}$/.test(x)))]; continue; }   // [] = none
    if (Array.isArray(kind)) { if (kind.includes(v)) out[k] = v; } else if (kind === 'bool') out[k] = !!v;
    else if (kind === 'num') { if (Number.isFinite(Number(v)) && !(['phone_show', 'show'].includes(k) && !Number(v))) out[k] = Number(v); } else if (String(v).trim()) out[k] = String(v).trim();
  }
  return out;
}
/** One resolver for a section: its own setting, else the card's. */
/** A Home section's width when the card doesn't say: on a large landscape screen Continue watching, Next Episode,
 *  Recently Added and Coming Soon share a row two by two (half as tall, no empty half-row); else the full width. */
function secWidthDef(c, id) {
  return (c._screen || 'tablet_landscape') === 'tablet_landscape' && /^(continue|next|recent|soon)$/.test(String(id)) ? 50 : 100;
}
function secStyle(c, id) {
  const s = { ...((c.home_style || {})[id] || {}), ...((c.sec_styles || {})[`${id}:${c._screen || 'tablet_landscape'}`] || {}) };
  const type = secType(c, id) || 'sensor';
  const collapsible = !!s.collapsible;
  const own0 = lookOwn(c, id), lkImg = own0.image;
  const image = (lkImg === 'fade' ? 'fanart' : lkImg) || s.image || defImage(c, String(id));
  const fanDef = fanKind(id) && image === 'fanart';   // any content section with fanart or a fade: the same defaults everywhere
  const own = fanDef ? { ...FAN_LOOK, ...(String(c._screen || '').startsWith('phone') ? PHONE_FAN_LOOK : {}), ...own0 } : own0;
  const listFan = fanDef && (s.layout || 'row') === 'list';
  const wide = (s.layout || 'row') === 'row' && image === 'fanart';
  // Cycle: the header chip turns the section's auto-rotate on / off; Cycle content says how (scroll or fade)
  const cycleMode = s.cycle_mode || (s.auto && s.auto !== 'off' ? s.auto : id === 'continue' ? 'fade' : 'scroll');
  const want = c._cycle?.[id], auto = want === undefined ? (s.auto || 'off') : want ? cycleMode : 'off';
  return { layout: s.layout || 'row', banner_img: s.banner_img === 'top' ? 'top' : 'left', img_pos: ['center', 'bottom'].includes(s.img_pos) ? s.img_pos : 'top', cycle_mode: cycleMode, cycle_chip: s.cycle_chip ?? true, image, fade: lkImg === 'fade', wide, lkind: SEC_KIND[type] || type, look: own, collapsible, collapsed: !!s.collapsed,
    icon: s.icon || SEC_TYPE_ICON[type] || '', show_icon: s.show_icon ?? (collapsible || !!s.icon), show_title: s.show_title ?? true,
    show_count: s.show_count ?? true, divider: s.divider ?? collapsible, head_style: s.head_style || (collapsible ? 'plain' : 'caps'), kind: s.kind || 'both', chips: !!s.chips,
    chips_pos: s.chips_pos || 'right', cycle_pos: s.cycle_pos || 'right', viewall_pos: s.viewall_pos || 'right', title_pos: s.title_pos || 'left', view_all: s.view_all ?? true,
    // in a shared row the layout says how many fit (c._fit, from rowFit); else the screen's Posters across (half for fanart)
    show: c._fit?.[id]?.show ?? (() => { const n = Math.max(1, Number((s.show ?? s.max) || c.across || cfg(c, 'across')) || 6);
      return Math.max(1, Math.round(wide && !(s.show ?? s.max) ? n / 2 : n)); })(),
    fit: c._fit?.[id],
    scroll: !!s.scroll, auto, scroll_dir: s.scroll_dir || ((s.layout || 'row') === 'list' ? 'up' : 'left'),
    speed: Number(s.speed ?? (auto === 'scroll' && s.layout !== 'banner' ? 30 : 5)), fade_ms: Math.max(0, Number(s.fade_ms ?? 1200)),
    flag: s.flag ?? cfg(c, 'flag'), flag_style: s.flag_style || (fanDef ? FAN_SEC.flag_style : 'corner'),
    // Size (% of the automatic size): its own, else every section's on this screen, else a fanart list's default
    size: (() => { const v = Number(s.size ?? c[`home_size_${c._screen || 'tablet_landscape'}`]) || (listFan ? FAN_SEC.size : 0); return v ? Math.max(50, Math.min(150, v)) : undefined; })(),
    width: Math.max(10, Math.min(100, Number(s.width) || secWidthDef(c, id))),
    banner: bannerOk(c, id) && (s.layout || (id === 'continue' && !c._phone_layout ? 'banner' : 'row')) === 'banner',
    get item_h() { return this.size === undefined ? undefined : this.banner ? Math.round(260 * this.size / 100) : (s.layout || 'row') === 'list' ? Math.round(150 * this.size / 100) : undefined; }, flag_items: Array.isArray(s.flag_items) ? s.flag_items : FACTS.map(([f]) => f),
    flag_px: Math.max(12, Math.min(40, Number(s.flag_px) || 20)), flag_bottom: Array.isArray(s.flag_bottom) ? s.flag_bottom : [], flag_pos: s.flag_pos || 'top',
    count_pos: s.count_pos || 'title', list_w: Number(s.list_w ?? (listFan ? FAN_SEC.list_w : 340)), type, s,
    get total() { return this.scroll || this.auto !== 'off' ? Math.max(this.show, Number(s.total ?? 30)) : this.show; },
    get max() { return this.total; } };
}
/** The section's own CSS custom properties (inline on the section; inherit the card's when unset). */
function secVars(st) {
  const s = st.s, clean = (v) => String(v).replace(/[;{}<>]/g, ''), v = [`--plc-li-w:${st.list_w}px`, `--plc-show:${st.show}`, `--plc-fade-ms:${st.fade_ms}ms`];
  if (st.item_h !== undefined) v.push(`--plc-li-h:${Number(st.item_h)}px`);
  if (st.size !== undefined) v.push(`--plc-size:${st.size / 100}`);
  if (st.fit) { v.push(`--plc-secw:${st.fit.secw}%`); if (st.fit.tw) v.push(`--plc-tw:${st.fit.twm || st.fit.tw}`); if (st.fit.th) v.push(`--plc-th:${st.fit.thm || st.fit.th}`); if (st.fit.tz) v.push(`--plc-tz:${st.fit.tz}`); }
  if (s.border_color) v.push('--plc-li-bdw:2px');
  for (const n of [1, 2, 3, 4]) {
    if (s[`l${n}_px`] !== undefined) v.push(`--plc-l${n}-px:${Number(s[`l${n}_px`])}px`);
    if (s[`l${n}_color`]) v.push(`--plc-l${n}-c:${clean(s[`l${n}_color`])}`);
  }
  if (s.radius !== undefined) v.push(`--plc-radius:${Number(s.radius)}px`);
  if (s.title_px !== undefined) v.push(`--plc-title-px:${Number(s.title_px)}px`);
  if (s.line_px !== undefined) v.push(`--plc-line-px:${Number(s.line_px)}px`);
  for (const [k, prop] of [['divider_color', '--plc-div-c'], ['title_color', '--plc-title-c'], ['line_color', '--plc-line-c'], ['flag_color', '--plc-flag-c'], ['item_bg', '--plc-li-bg'], ['border_color', '--plc-li-bd']]) {
    if (s[k]) v.push(`${prop}:${clean(s[k])}`);
  }
  return v.join(';');
}
/** A Plex Center item as an upcoming-media item, so both get the same $keyword lines. */
function plexAsUmc(it) {
  const mins = it.duration ? Math.round(it.duration / 60) : '';
  return { title: it.show || it.title, episode: it.type === 'episode' ? it.title : '', airdate: it.added || '', release: '$day, $date $time',
    number: it.type === 'episode' && it.season != null ? `S${String(it.season).padStart(2, '0')}E${String(it.episode).padStart(2, '0')}` : '',
    rating: it.rating ? `★ ${Number(it.rating).toFixed(1)}` : '', runtime: mins, genres: (it.genres || []).join(', '), studio: it.studio || '' };
}
/** A text line worth showing: one with a letter or a digit (not a lone "," or "-" left by empty fields). */
const hasText = (l) => !!l && /[\p{L}\p{N}]/u.test(String(l));
const PLEX_LINE_DEFAULTS = { title_default: '$title', line1_default: '$episode', line2_default: '$release', line3_default: '$number - $rating - $runtime', line4_default: '$genres' };

/** Tabs in the user's order: [{id: 'home'} | library]. tab_order holds 'home' and library titles; new ones are appended. */
function tabOrder(c, libs, calendar = false) {
  const all = [{ id: 'home', title: 'Home' }, ...(calendar ? [{ id: 'calendar', key: 'calendar', title: 'Calendar', type: 'calendar' }] : []), ...libs.map((l) => ({ ...l, id: l.title }))];
  const want = (Array.isArray(c.tab_order) ? c.tab_order : []).filter((id) => all.some((t) => t.id === id));
  return [...want.map((id) => all.find((t) => t.id === id)), ...all.filter((t) => !want.includes(t.id))];
}

/** Home sections in their default order: [id, label]. Rows are keyed by their sensor. */
function homeSections(c) {
  const t = (id) => c.sec_styles?.[`${id}:${c._screen || 'tablet_landscape'}`]?.title || c.home_style?.[id]?.title;
  return [...HOME_BUILTIN.map(([id, n]) => [id, t(id) || n]),
    ...(c.home_extra || []).map((e) => [e.id, t(e.id) || SEC_TYPE_TITLE[e.type]]),
    ...(c.home_cards?.length ? [['cards', 'Extra cards']] : [])];
}
/** The user's order (unknown ids dropped, new sections appended); a Content Layout's rows give it when set. */
function homeOrder(c) {
  const all = homeSections(c).map(([id]) => id);
  const src = Array.isArray(c._layout_rows) ? c._layout_rows.flatMap((r) => (Array.isArray(r) ? r : r?.items || [])) : (c.home_order || []);
  const want = [...new Set(src.filter((id) => all.includes(id)))];
  if (!want.includes('next') && want.includes('continue') && all.includes('next')) want.splice(want.indexOf('continue') + 1, 0, 'next');   // 2026.11.19: Next Episode after Continue watching
  return [...want, ...all.filter((id) => !want.includes(id))];
}
const homeVisible = (c, id) => !(c.home_hidden || []).includes(id);
/** Content Layout: the Home sections in rows on this screen, [{ ids, match, h }], each section once, in order.
 *  Saved as home_layout_<screen>; without one (or for sections added since), sections fill rows by Width in Home order. */
function homeRows(c) {
  const order = homeOrder(c), known = new Set(order), seen = new Set(), rows = [];
  for (const r of (Array.isArray(c._layout_rows) ? c._layout_rows : [])) {
    const o = Array.isArray(r) ? { items: r } : r && typeof r === 'object' ? r : null;
    if (!o || !Array.isArray(o.items)) continue;
    const ids = o.items.filter((id) => known.has(id) && !seen.has(id) && seen.add(id));
    if (ids.length) rows.push({ ids, master: o.match === false ? 'none' : typeof o.master === 'string' ? o.master : undefined });
  }
  let cur = null, used = 0;
  for (const id of order) {
    if (seen.has(id)) continue;
    const w = secStyle(c, id).width;
    if (!cur || used + w > 100.5) { cur = { ids: [] }; rows.push(cur); used = 0; }
    cur.ids.push(id); used += w;
  }
  return rows;
}
/** What a section is to a row's height: a banner, a poster / fanart row (tile), or neither (lists, Watching now, its own Items to show). */
function rowKind(c, id) {
  if (id === 'watching' || id === 'cards') return '';
  const st = secStyle({ ...c, _fit: undefined }, id);
  return st.banner ? 'banner' : st.layout === 'row' && !(st.s.show ?? st.s.max) ? 'tile' : '';
}
/** The row's height master: the one picked, else the first banner / poster row in it; null when matching is off or
 *  nothing else in the row can follow it. */
function rowMaster(c, row, ids = row.ids) {
  if (row.master === 'none' || ids.length < 2) return null;
  const ok = ids.filter((id) => rowKind(c, id));
  const m = ok.includes(row.master) ? row.master : ok[0];
  return m && ok.some((id) => id !== m) ? m : null;
}
/** Rows as saved: a plain list of ids, or { items, match: false, h } when a row has its own options. */
const packRows = (rows) => rows.filter((r) => r.ids.length).map((r) => (r.master ? { items: [...r.ids], master: r.master } : [...r.ids]));
const r4 = (x) => Math.round(x * 10000) / 10000;
const ROW_H = 280, ROW_HEAD = 34, rowBelow = (a) => (a < 1 ? 58 : 0);   // a section's header; the text under a poster (fanart's is on it)
/** Sections sharing a Home row: each one's share of the row (--plc-secw); poster / fanart sizes from the WHOLE row's
 *  width (100cqw), so a narrower section shows fewer items the same size. With a height master, the others are sized
 *  so each whole section (header, pictures, text) is as tall as it: estimated here, then measured (_matchRows).
 *  W: the row's width in px, to count what fits. */
/** Each section's share of its row (%): its own Width; sections without one share what's left (at least 10 %);
 *  scaled down if they add up to more than 100. */
function rowShares(c, ids) {
  const base = { ...c, _fit: undefined }, sts = ids.map((id) => secStyle(base, id));
  const own = sts.map((st) => (st.s.width !== undefined ? st.width : null)), set = own.reduce((a, w) => a + (w ?? 0), 0), u = own.filter((w) => w == null).length;
  const ws = own.map((w) => w ?? Math.max(10, (100 - set) / Math.max(1, u)));
  const sum = ws.reduce((a, b) => a + b, 0) || 100;
  return Object.fromEntries(ids.map((id, i) => [id, r4(ws[i] / sum * 100)]));
}
function rowFit(c, ids, row, W, hFill = 0) {
  const n = ids.length, gs = r4(16 * (n - 1) / n), base = { ...c, _fit: undefined };
  const sts = ids.map((id) => secStyle(base, id)), shares = rowShares(c, ids);
  const out = {}, master = rowMaster(c, row, ids);
  sts.forEach((st, i) => {
    const id = ids[i], o = out[id] = { secw: shares[id], kind: rowKind(c, id), size: (st.size ?? 100) / 100 };
    if (o.kind === 'tile') {
      const N = st.show;
      Object.assign(o, { a: st.image === 'fanart' ? 16 / 9 : 2 / 3, twx: `((100cqw - ${(N - 1) * 12}px) / ${N} - 4px)`, twn: (W - (N - 1) * 12) / N - 4 });
    }
  });
  const m = master && out[master];
  // the row's height: every matched section, its title, pictures and text included, this tall (the master's Height × 280 px)
  const H = m ? Math.round(hFill || ROW_H * m.size) : 0;
  const share = m ? m.size : 1;   // Fill the screen: the height it worked out last time
  for (const id of ids) {
    const o = out[id], secW = W * o.secw / 100 - gs, follow = !!m && !!o.kind;
    if (o.kind === 'tile') {
      if (follow) {   // as tall as the master: the picture gets what the header and the text leave
        const ih = Math.max(40, H - ROW_HEAD - rowBelow(o.a));
        // at least two side by side: a wide picture (fanart) in a tall row is cropped rather than shown one at a time
        o.maxw = Math.max(40, (secW - 12) / 2);
        const tw = Math.min(ih * o.a, o.maxw);
        o.show = Math.max(1, Math.round((secW + 12) / (tw + 12)));
        o.tw = `${Math.round(tw * 10) / 10}px`; o.th = `${Math.round(ih)}px`; o.follow = true;
      } else {
        const want = o.twn * o.size;   // how many fit at the wanted size, rounded; then they share the width exactly
        o.show = Math.max(1, Math.round((secW + 12) / (want + 12)));
        o.tw = `calc((100cqw * ${r4(o.secw / 100)} - ${gs}px - ${(o.show - 1) * 12}px) / ${o.show})`;
        if (o.size > 1) { o.show = Math.max(1, Math.floor((secW + 12) / (want + 12))); o.tw = `calc(${o.twx} * ${r4(o.size)})`; }   // bigger: the row scrolls
      }
    } else if (o.kind === 'banner' && m) {
      o.lih = `${H}px`; o.size = r4(Math.max(0.5, Math.min(1.5, H / 260))); o.follow = true;
    }
  }
  return { ids: out, style: `--plc-gs:${gs}px`, master: m ? master : null, h: H, share };
}

/** Inline style for this card's ha-card (background, border, radius, shadow); sanitized, never a stylesheet. */
function haCardStyle(c) {
  const clean = (v) => String(v).replace(/[;{}<>]/g, '');
  const o = [];
  if (c.card_bg) o.push(`--ha-card-background:${clean(c.card_bg)}`, `background:${clean(c.card_bg)}`);
  if (c.card_border_width !== undefined) o.push(`--ha-card-border-width:${Number(c.card_border_width)}px`, `border-width:${Number(c.card_border_width)}px`);
  if (c.card_border_color) o.push(`--ha-card-border-color:${clean(c.card_border_color)}`, `border-color:${clean(c.card_border_color)}`);
  if (c.card_radius !== undefined) o.push(`--ha-card-border-radius:${Number(c.card_radius)}px`, `border-radius:${Number(c.card_radius)}px`, 'overflow:clip');
  if (SHADOWS[c.card_shadow]) o.push(`--ha-card-box-shadow:${SHADOWS[c.card_shadow]}`, `box-shadow:${SHADOWS[c.card_shadow]}`);
  return o.join(';');
}

/** The screen the card on this page is showing now (for the editor's "this device" marker). */
const SHOWN = { screen: null };
/** The editor's preview: the screen type picked under Screens → Currently editing, and whether it stays still. */
const PREVIEW = { screen: null, still: (() => { try { return localStorage.getItem('plc-preview-still') !== '0'; } catch { return true; } })() };
/** Each screen type at a typical real size (CSS px): the preview draws the card at this width, scaled to fit. */
const SCREEN_PX = { tablet_landscape: [1280, 800], tablet_portrait: [800, 1280], phone_portrait: [412, 915], phone_landscape: [915, 412] };
function setPreview(changes) {
  const before = JSON.stringify(PREVIEW);
  Object.assign(PREVIEW, changes);
  if ('still' in changes) { try { localStorage.setItem('plc-preview-still', PREVIEW.still ? '1' : '0'); } catch { /* */ } }
  if (JSON.stringify(PREVIEW) !== before) window.dispatchEvent(new CustomEvent('plex-center-preview', { detail: { ...PREVIEW } }));
}
const SAVED_KEYS = ['tab', 'sort', 'unwatched', 'genre', 'decade', 'rating', 'short', 'view'];
const pickSaved = (v) => Object.fromEntries(SAVED_KEYS.filter((k) => v[k] !== undefined && v[k] !== null).map((k) => [k, v[k]]));
const RECENT_KEY = 'plc-recent-searches';
function recentSearches() { try { const a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 8) : []; } catch { return []; } }
function addRecent(q) {
  q = String(q || '').trim();
  if (q.length < 2) return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...recentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8))); } catch { /* */ }
}

const tabIcon = (t, c = {}) => (c.page_icons?.[t.id]) || (t.id === 'calendar' ? 'mdi:calendar-month' : t.id === 'home' ? 'mdi:home' : t.type === 'movie' ? 'mdi:movie-open' : t.type === 'show' ? 'mdi:television-classic' : 'mdi:folder-play');
/** Skip intro / Skip credits at position p (s) of an item d long: {label, to} or null. Credits that run to the end
 *  aren't offered (Up next takes over there). */
function markerSkip(mk, p, d) {
  if (!mk) return null;
  const [is, ie] = mk.intro || [], [cs, ce] = mk.credits || [];
  if (mk.intro && p >= is && p < ie - 2) return { label: 'Skip intro', to: ie };
  if (mk.credits && p >= cs && p < ce - 2 && (!d || ce < d - 10)) return { label: 'Skip credits', to: ce };
  return null;
}
/** What Easy AV Control says a start / stop is busy with (its `current.kind`). */
const AV_DOING = { power_on: 'Power on', boot: 'Starting up', reload: 'Reconnecting', ready: 'Waiting until ready', turn_on: 'Turning on',
  warm_up: 'Warming up', step: 'Setting up', wait: 'Waiting', hooks: 'Running scripts', turn_off: 'Turning off', power_off: 'Power off' };
const isPortrait = () => (typeof matchMedia === 'function' ? matchMedia('(orientation: portrait)').matches : true);
/** The config the card renders with: the current screen's settings, under the names the renderer reads. */
function screenOf(phone, portrait) { return `${phone ? 'phone' : 'tablet'}_${portrait ? 'portrait' : 'landscape'}`; }
function effectiveConfig(c, phone, portrait = isPortrait()) {
  const sc = screenOf(phone, portrait), g = (k) => cfg(c, `${sc}_${k}`);
  return { ...c, _screen: sc, _phone_layout: !!phone, home_order: c[`home_order_${sc}`], home_hidden: c[`home_hidden_${sc}`], _layout_rows: c[`home_layout_${sc}`], scale: Number(g('scale')) || 100, across: Math.max(1, Math.min(12, Number(g('across')) || 3)),
    library_view: g('view'), search_mode: g('search'), tv_picker: g('tvs'), tabs_mode: g('tabs'), filters_mode: g('filters'), header_mode: g('header'),
    hide_on_scroll: !!g('hide'), swipe_tabs: !!g('swipe'), footer_sticky: !!g('footer_sticky'), now_playing: !phone && g('now_playing') === 'panel' ? 'panel' : 'off', slim_position: g('slim_position') };
}

/** Per-card custom properties (never written into the stylesheet). */
function cardVars(c) {
  const across = Math.max(1, Math.min(12, Number(c.across ?? cfg(c, 'across')) || 6));
  const v = [`--plc-across:${across}`, `--plc-across-fan:${c._screen === 'phone_landscape' ? Math.max(2, across - 1) : Math.max(1, Math.round(across / 2))}`, `--plc-scale:${Math.max(0.5, Math.min(2, (Number(cfg(c, 'scale')) || 100) / 100))}`, `--plc-poster-w:${Number(cfg(c, 'poster_width')) || 130}px`, `--plc-radius:${Number(cfg(c, 'corner_radius'))}px`,
    `--plc-title-px:${Number(cfg(c, 'title_size'))}px`, `--plc-line-px:${Number(cfg(c, 'line_size'))}px`,
    `--plc-head-px:${Number(cfg(c, 'header_size'))}px`, `--plc-sec-px:${Number(cfg(c, 'section_size'))}px`, `--plc-pad:${Number(cfg(c, 'card_padding'))}px`,
    `--plc-offset:${Number(cfg(c, 'screen_offset'))}px`, `--plc-search-w:${Number(cfg(c, 'search_width'))}px`];
  const pl = pageLook(c);
  for (const [k, d] of Object.entries(COLOR_DEFS)) { const val = k.startsWith('page_') ? pl[k] : c[k]; if (val && d[3]) v.push(`${d[3]}:${String(val).replace(/[;{}<>]/g, '')}`); }
  return v.join(';');
}



/** Real playback (not the 30 s title-page preview). */
function isRealPlayback(st) {
  if (!st || !['playing', 'paused', 'buffering'].includes(st.state)) return false;
  const d = Number(st.attributes?.media_duration);
  return !(d > 0 && d <= PREVIEW_MAX_S);
}

/** Live position in seconds from position + position_updated_at. */
function livePosition(st, now = Date.now()) {
  const a = st?.attributes || {};
  let p = Number(a.media_position);
  if (!Number.isFinite(p)) return null;
  if (st.state === 'playing' && a.media_position_updated_at) p += Math.max(0, (now - Date.parse(a.media_position_updated_at)) / 1000);
  const d = Number(a.media_duration);
  return d > 0 ? Math.min(p, d) : p;
}

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(Number(s) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};
/** 1h 13m / 45m */
const fmtRun = (s) => { const m = Math.round((Number(s) || 0) / 60), h = Math.floor(m / 60); return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
const endsAt = (remainingS, clock = '12', now = Date.now()) =>
  new Date(now + Math.max(0, remainingS) * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: clock !== '24' });


/** upcoming-media deep_link ('…/server/<id>/details?key=%2Flibrary%2Fmetadata%2F<key>') → { server, key }. */
function deepLinkKey(url) {
  const m = /\/server\/([A-Za-z0-9]+)\/details\?key=%2Flibrary%2Fmetadata%2F(\d+)/.exec(String(url || ''));
  return m ? { server: m[1], key: m[2] } : null;
}


// --------------------------------------------- upcoming-media rows (adapted from upcoming-media-card, MIT)

/** Items of an upcoming-media sensor: entry 0 is the template (line defaults), the rest are items. */
function umcItems(st) {
  const data = st?.attributes?.data;
  let list = data;
  if (typeof data === 'string') { try { list = JSON.parse(data); } catch { list = []; } }
  if (!Array.isArray(list) || !list.length) return { defaults: {}, items: [] };
  return { defaults: list[0] || {}, items: list.slice(1).filter((x) => x && x.title) };
}

function formatDate(input, format = 'mm/dd/yy') {
  const s = String(input || '');
  let d, m, y2, y4;
  if ((format === 'yyyy' || format === '(yyyy)') && /^\d{4}$/.test(s)) return format === '(yyyy)' ? `(${s})` : s;
  if (/T\d+:\d+:\d+/.test(s)) {
    const dt = new Date(s);
    if (isNaN(dt)) return '';
    d = String(dt.getDate()).padStart(2, '0'); m = String(dt.getMonth() + 1).padStart(2, '0');
    y4 = String(dt.getFullYear()); y2 = y4.slice(-2);
  } else if (/^\d+-\d+-\d+/.test(s)) {
    [y4, m, d] = s.slice(0, 10).split('-'); y2 = y4.slice(-2);
  } else return '';
  const map = { dd: d, d: String(Number(d)), mm: m, m: String(Number(m)), yyyy: y4, yy: y2 };
  const mark = '\u0000';
  return String(format).replace(/yyyy|yy|mm|m|dd|d/g, (t) => (map[t] ?? t) + mark)
    .replace(new RegExp(mark + '(?=\\d)', 'g'), '/').replace(new RegExp(mark, 'g'), '');
}

const KEYWORDS = /\$title|\$episode|\$genres|\$number|\$se\b|\$type\b|\$rating|\$release|\$runtime|\$studio|\$day|\$date|\$time|\$aired|\$tmdb_id|\$empty/g;

/** Title + line 1–4 of an item: $keywords replaced; a '-'-separated part whose keyword is empty is dropped. */
function umcLines(item, defaults, c, now = Date.now()) {
  const keys = umcKeys(item, c, now);
  const tpl = [c.title_text || defaults.title_default || '$title', c.line1_text || defaults.line1_default || '$episode',
    c.line2_text || defaults.line2_default || '$release', c.line3_text || defaults.line3_default || '$rating - $runtime',
    c.line4_text || defaults.line4_default || '$number - $studio', c.line5_text || defaults.line5_default || '$empty'];
  return tpl.map((t) => {
    const parts = String(t).replace(/ - /g, '-').split('-')
      .map((p) => p.replace(KEYWORDS, (k) => (keys[k] == null ? '\u0001' : keys[k])))
      .filter((p) => !p.includes('\u0001'));
    return parts.join(' - ').replace(KEYWORDS, (k) => keys[k] ?? '').trim();
  });
}
/** The $keyword values of an upcoming-media style item. */
function umcKeys(item, c, now = Date.now()) {
  const fmt = cfg(c, 'date');
  const air = item.airdate ? new Date(item.airdate) : null;
  const days = air && !isNaN(air) ? Math.round(Math.abs(now - air.getTime()) / 86400000) : 99;
  let runtime = '';
  if (/^\d+$/.test(String(item.runtime || ''))) {
    const t = Number(item.runtime), h = Math.floor(t / 60);
    runtime = (h ? `${h}hr ` : '') + (t % 60 ? `${t % 60}min` : '');
  }
  const keys = {
    $title: item.title || null, $episode: item.episode || null,
    $genres: (Array.isArray(item.genres) ? item.genres.join(', ') : item.genres) || null,
    $number: item.number || null, $rating: item.rating || null, $type: item.type_label || null,
    $se: (() => { const m = /S0*(\d+)\s*[E·]\s*0*(\d+)/i.exec(String(item.number || '').replace(/ · E/, 'E')); return m ? `S${m[1]} E${m[2]}` : (item.number || null); })(),
    $release: String(item.release || '').replace('$date', formatDate(item.airdate, fmt)).replace('$year', formatDate(item.airdate, 'yy')) || null,
    $runtime: runtime || null, $studio: item.studio || null,
    $day: air && !isNaN(air) ? air.toLocaleDateString([], { weekday: days <= 7 ? 'long' : 'short' }) : null,
    $date: formatDate(item.airdate, fmt) || null,
    $time: air && !isNaN(air) ? air.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: cfg(c, 'clock') !== '24' }) : null,
    $aired: formatDate(item.aired, fmt) || null, $tmdb_id: item.tmdb_id || null, $empty: '',
  };
  return keys;
}

// ------------------------------------------------------------------------------------------- card CSS
// Constant for every instance. Per-card values arrive as custom properties on .plc (cardVars()).

const CARD_CSS = `
.plc { --plc-a: var(--plc-accent, var(--accent-color, var(--primary-color)));
  --plc-bg2: var(--secondary-background-color, rgba(127,127,127,.12));
  --plc-r: var(--plc-radius, 10px);
  display: block; position: relative; overflow: clip; color: var(--primary-text-color); padding: var(--plc-pad, 14px); box-sizing: border-box;
  zoom: var(--plc-scale, 1); }
.plc *, .plc *::before, .plc *::after { box-sizing: border-box; }
.plc button { font: inherit; color: inherit; cursor: pointer; }
.plc ha-icon { --mdc-icon-size: 20px; }
.plc-top { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.plc .plc-top:empty { display: none; }
.plc-title { margin: 0; font-size: var(--plc-head-px, 20px); font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
.plc-sp { flex: 1; }
.plc-tvs { display: flex; gap: 6px; flex-wrap: wrap; }
.plc-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--divider-color, #444);
  background: transparent; font-size: .85em; font-weight: 600; white-space: nowrap; }
.plc-chip.on { border-color: var(--plc-a); background: color-mix(in srgb, var(--plc-a) 18%, transparent); }
.plc-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--disabled-text-color, #777); }
.plc-dot.on { background: var(--success-color, #4caf50); } .plc-dot.play { background: var(--plc-a); }
.plc-cast { --mdc-icon-size: 18px; flex: none; color: var(--disabled-text-color, #777); padding: 4px; margin: -4px; border-radius: 50%; }
.plc-cast.tap, .plc-dothit { cursor: pointer; }
.plc-avbtn { gap: 6px; }
.plc-avbtn.st-active { border-color: var(--success-color, #4caf50); color: var(--success-color, #4caf50); }
.plc-avbtn.st-starting, .plc-avbtn.st-stopping { border-color: var(--plc-a); color: var(--plc-a); animation: plc-avpulse 1.4s ease-in-out infinite; }
.plc-avbtn.st-error { border-color: var(--error-color, #db4437); color: var(--error-color, #db4437); }
@keyframes plc-avpulse { 50% { opacity: .55; } }
.plc-avflow { padding: 16px 18px; display: flex; flex-direction: column; gap: 8px; }
.plc-avhead { display: flex; align-items: center; gap: 8px; } .plc-avhead .plc-eyebrow { flex: 1; }
.plc-avsteps { display: flex; align-items: center; gap: 10px; font-size: .85em; color: var(--secondary-text-color); } .plc-avsteps .plc-bar-track { flex: 1; }
.plc-avnow ha-icon, .plc-avdev.busy ha-icon, .plc-avbar ha-icon:first-child { animation: plc-spin 1s linear infinite; }
.plc-avbar.error ha-icon:first-child { animation: none; }
@keyframes plc-spin { to { transform: rotate(360deg); } }
.plc-avdevs { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
.plc-avdev { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 10px; background: var(--plc-bg2); }
.plc-avdev ha-icon { --mdc-icon-size: 20px; } .plc-avdev .n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .plc-avdev .s { font-size: .85em; color: var(--secondary-text-color); }
.plc-avdev.ok ha-icon { color: var(--success-color, #4caf50); } .plc-avdev.busy ha-icon { color: var(--plc-a); }
.plc-avdev.bad ha-icon, .plc-averr { color: var(--error-color, #db4437); } .plc-avdev.wait ha-icon { color: var(--disabled-text-color, #777); }
.plc-averr, .plc-avwarn { display: flex; gap: 6px; align-items: flex-start; } .plc-avwarn ha-icon { color: var(--warning-color, #ff9800); }
.plc-avother { margin-top: 8px; }
.plc-avthen { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, var(--plc-a) 14%, transparent); }
.plc-avthen span { flex: 1; min-width: 0; } .plc-avthen ha-icon { color: var(--plc-a); }
.plc-avbar { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; margin: 0 0 8px; border: 1px solid var(--plc-a); border-radius: 12px;
  background: color-mix(in srgb, var(--plc-a) 14%, transparent); color: var(--primary-text-color); font: inherit; cursor: pointer; text-align: left; }
.plc-avbar span { flex: 1; } .plc-avbar.error { border-color: var(--error-color, #db4437); background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent); }
.plc-dothit { display: inline-flex; align-items: center; justify-content: center; padding: 8px; margin: -8px; border-radius: 50%; flex: none; }
.plc-dothit:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
.plc-cast.on { color: var(--success-color, #4caf50); } .plc-cast.play { color: var(--plc-a); } .plc-cast.resume { color: var(--warning-color, #ff9800); }
.plc-cast.tap:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
.plc-menu-ind { width: 24px; flex: none; display: flex; align-items: center; justify-content: center; }
.plc-menu-ind .plc-cast { --mdc-icon-size: 22px; }
.plc-dot.resume { background: var(--warning-color, #ff9800); box-shadow: 0 0 0 2px color-mix(in srgb, var(--warning-color, #ff9800) 35%, transparent); }
.plc-tv-resume { --mdc-icon-size: 15px; color: var(--warning-color, #ff9800); margin-left: 2px; }
.plc-sess.resume { opacity: .9; border: 1px dashed color-mix(in srgb, var(--warning-color, #ff9800) 60%, transparent); cursor: pointer; }
.plc-sess.resume .plc-sess-art.app ha-icon { color: var(--warning-color, #ff9800); }
.plc-resume-st { color: var(--warning-color, #ff9800); }
.plc-chip.plc-openshow { margin: 6px 0 2px; }
.plc-cycle { font-size: .8em; padding: 2px 10px; letter-spacing: normal; text-transform: none; font-weight: 600; }
.plc-cycle ha-icon { --mdc-icon-size: 14px; }
.plc-vasheet .plc-grid { --plc-across: 5; }
.plc.phone .plc-vasheet .plc-grid { --plc-across: 2; }
.plc-viewall[role="button"] { cursor: pointer; white-space: nowrap; }
.plc-side-info .plc-chip.plc-openshow { align-self: center; }
.plc-resume-btns { display: flex; gap: 6px; align-items: center; margin-top: 6px; }
.plc-resume-btns .plc-btn { padding: 4px 12px; min-height: 30px; }
.plc-select, .plc-search { padding: 7px 10px; border-radius: 8px; border: 1px solid var(--divider-color, #444); background: var(--plc-bg2);
  color: var(--primary-text-color); font: inherit; font-size: .9em; min-width: 0; }
.plc-search { flex: 1 1 180px; max-width: 320px; }
.plc-tabs { display: flex; gap: 4px; margin: 10px 0 8px; overflow-x: auto; scrollbar-width: none; }
.plc-tabs::-webkit-scrollbar { display: none; }
.plc-tab { padding: 7px 14px; border: none; border-radius: 8px; background: transparent; font-weight: 700; font-size: .92em; white-space: nowrap;
  color: var(--secondary-text-color); }
.plc-tab.on { color: var(--primary-text-color); background: var(--plc-bg2); box-shadow: inset 0 -2px 0 var(--plc-a); }
.plc-chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0 10px; }
/* items in a look (calendar) */
.plc-ci { --li-title-px: 15px; position: relative; display: flex; align-items: center; gap: 10px; width: 100%; min-width: 0; padding: 8px; border: none; border-radius: 10px;
  text-align: left; background: color-mix(in srgb, var(--c) 8%, var(--plc-bg2)); color: inherit; font: inherit; cursor: pointer; overflow: hidden; }
.plc-ci.bordered { border-left: 4px solid var(--c); }
.plc-ci:hover { filter: brightness(1.1); }
.plc-ci.phone { padding: 10px 12px; border-radius: 14px; }
.plc-ci-poster { position: relative; flex: none; width: calc(var(--li-title-px) * 2.9); aspect-ratio: 2 / 3; border-radius: 6px; background: #222 center / cover no-repeat;
  display: flex; align-items: center; justify-content: center; }
.plc-ci.big .plc-ci-poster { width: calc(var(--li-title-px) * 4.4); }
.plc-ci.phone .plc-ci-poster { width: calc(var(--li-title-px) * 3.6); }
.plc-ci-txt { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; padding-right: 22px; line-height: 1.25; }
.plc-ci-title { font-size: var(--li-title-px); font-weight: var(--li-title-w); color: var(--li-title-c, var(--primary-text-color)); overflow: hidden; text-overflow: ellipsis; }
.plc-ci-info { font-size: var(--li-info-px); font-weight: var(--li-info-w); color: var(--li-info-c, var(--secondary-text-color)); }
.plc-ci-info b, .plc-ci .plc-fv[data-f="badge"] { color: var(--c); font-weight: 700; }
.plc-ci-extra { font-size: var(--li-extra-px, 12px); font-weight: var(--li-extra-w, 400); color: var(--li-extra-c, var(--secondary-text-color)); }
.plc-ci-when { font-size: var(--li-when-px); font-weight: var(--li-when-w); color: var(--li-when-c, var(--secondary-text-color)); }
.plc-ci-meta { font-size: var(--li-meta-px); font-weight: var(--li-meta-w); color: var(--li-meta-c, var(--secondary-text-color)); opacity: .85; }
.plc-ci-time, .plc-ci-type { position: absolute; right: 3px; bottom: 3px; }
.plc-ci-time { padding: 1px 5px; border-radius: 4px; background: rgba(0,0,0,.72); color: #fff; font-size: 10px; font-weight: 700; }
.plc-ci-time + .plc-ci-type { bottom: 22px; }
.plc-ci-type { --mdc-icon-size: 16px; color: #fff; filter: drop-shadow(0 1px 2px rgba(0,0,0,.9)); }
.plc-ci-corner { position: absolute; right: 8px; bottom: 8px; width: 60px; height: 40px; z-index: 1; }
.plc-ci-avail { position: absolute; top: 8px; right: 8px; width: 10px; height: 10px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 2px rgba(0,0,0,.35); z-index: 2; }
.plc-ci-watched { position: absolute; top: 6px; right: 6px; --mdc-icon-size: 18px; color: #22c55e; z-index: 2; }
.plc-ci .plc-calp-ring { margin-left: auto; z-index: 1; }
/* fanart: the backdrop behind the text, with a shade so the text stays readable */
.plc-ci.img-fanart, .plc-ci.img-fade { min-height: calc(var(--li-title-px) * 5.6); align-items: flex-end; }
.plc-ci.img-fanart .plc-ci-fan { position: absolute; inset: 0; background: #222 center / cover no-repeat; }
.plc-ci.img-fanart .plc-ci-fan::after { content: ''; position: absolute; inset: 0; background: var(--li-fanbg, linear-gradient(to top, rgb(0 0 0 / .9), rgb(0 0 0 / 0) 65%)); }
.plc-ci.img-fanart.tbg-box .plc-ci-fan::after, .plc-ci.img-fanart.tbg-none .plc-ci-fan::after { display: none; }
.plc-ci.img-fanart.tbg-box .plc-ci-txt { padding: 6px 8px; isolation: isolate; }
.plc-ci.img-fanart.tbg-box .plc-ci-txt::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: 8px; background: rgb(0 0 0 / var(--li-fanbg-a, .9));
  filter: blur(var(--li-fanbg-blur, 0px)); -webkit-mask-image: var(--li-boxmask, none); mask-image: var(--li-boxmask, none); }
.plc-ci.img-fanart .plc-ci-txt > span { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
/* fanart – fade (the upcoming-media look): the backdrop on the right, fading in behind the text */
.plc-ci.img-fade { background: var(--plc-li-bg, #0d0d0d); align-items: center; }
.plc-ci.img-fade .plc-ci-fan { position: absolute; top: 0; right: 0; bottom: 0; width: var(--li-fade-w, 62%); background: center / cover no-repeat;
  -webkit-mask-image: linear-gradient(to right, transparent var(--li-fade-s, 0%), rgb(0 0 0 / .04) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .15), rgb(0 0 0 / .15) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .3), rgb(0 0 0 / .35) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .45), rgb(0 0 0 / .6) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .6), rgb(0 0 0 / .82) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .75), rgb(0 0 0 / .95) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .9), #000 calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%)));
  mask-image: linear-gradient(to right, transparent var(--li-fade-s, 0%), rgb(0 0 0 / .04) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .15), rgb(0 0 0 / .15) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .3), rgb(0 0 0 / .35) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .45), rgb(0 0 0 / .6) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .6), rgb(0 0 0 / .82) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .75), rgb(0 0 0 / .95) calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%) * .9), #000 calc(var(--li-fade-s, 0%) + var(--li-fade-d, 45%))); }
.plc-ci.img-fade .plc-ci-txt { max-width: 62%; }
/* calendar: phones */
.plc-calp-head { display: flex; align-items: center; gap: 10px; margin: 4px 0 10px; }
.plc-calp-head > ha-icon { --mdc-icon-size: 30px; color: var(--plc-a); }
.plc-calp-ttl { display: flex; flex-direction: column; line-height: 1.15; }
.plc-calp-ttl span { font-size: .8em; color: var(--plc-a); }
.plc-calp-ttl b { font-size: 1.35em; }
.plc-calp-legend { display: inline-flex; gap: 4px; }
.plc-calp-legend i { width: 9px; height: 9px; border-radius: 50%; }
.plc-calp-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.plc-calp-cell { position: relative; aspect-ratio: 1 / 1; min-width: 0; border: none; border-radius: 8px; background: var(--plc-bg2); color: inherit; font: inherit;
  display: flex; flex-direction: column; align-items: stretch; padding: 3px 4px; cursor: pointer; text-align: left; overflow: hidden; }
.plc-calp-cell.out { opacity: .45; }
.plc-calp-cell.today { box-shadow: inset 0 0 0 1.5px var(--plc-a); }
.plc-calp-cell.sel { background: color-mix(in srgb, var(--plc-a) 35%, var(--plc-bg2)); box-shadow: inset 0 0 0 2px var(--primary-text-color); }
.plc-calp-num { align-self: flex-end; font-size: .8em; font-weight: 600; color: var(--secondary-text-color); }
.plc-calp-cell.sel .plc-calp-num, .plc-calp-cell.today .plc-calp-num { color: var(--primary-text-color); font-weight: 800; }
.plc-calp-lbl { font-size: .58em; font-weight: 700; line-height: 1.05; }
.plc-calp-dots { margin-top: auto; display: flex; gap: 2px; justify-content: center; padding-bottom: 2px; }
.plc-calp-dots i { width: 6px; height: 6px; border-radius: 50%; }
.plc-calp-views { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; }
.plc-calp-strip .plc-calp-cell { aspect-ratio: auto; min-height: 64px; align-items: center; text-align: center; }
.plc-calp-strip .plc-calp-num { align-self: center; font-size: 1.05em; }
.plc-calp-wd { display: block; font-size: 11px; opacity: .7; text-transform: uppercase; }
.plc-calp-dayh { display: block; width: 100%; text-align: left; border: none; background: none; color: var(--secondary-text-color); font: inherit;
  font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; padding: 8px 2px 0; cursor: pointer; }
.plc-calp-dayh.today { color: var(--plc-a); }
.plc-calp-sep { height: 4px; border-radius: 2px; margin: 12px 4px; background: var(--plc-bg2); }
.plc-calp-list { display: flex; flex-direction: column; gap: 10px; }
.plc-calp-ring { flex: none; margin-left: auto; width: 34px; height: 34px; border-radius: 50%; border: 3px solid var(--c); display: flex; align-items: center; justify-content: center;
  font-weight: 800; color: var(--c); }
/* calendar */
.plc-cal-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 4px 0 10px; }
.plc-cal-title { display: flex; align-items: center; gap: 10px; font-size: 1.35em; font-weight: 800; }
.plc-cal-title ha-icon { --mdc-icon-size: 26px; color: var(--plc-a); }
.plc-cal-nav { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.plc-cal-views { display: inline-flex; border: 1px solid var(--divider-color, #444); border-radius: 999px; overflow: hidden; }
.plc-cal-views button { border: none; background: none; color: var(--secondary-text-color); font: inherit; font-size: .85em; font-weight: 600; padding: 6px 12px; cursor: pointer; }
.plc-cal-views button.on { background: color-mix(in srgb, var(--plc-a) 20%, transparent); color: var(--primary-text-color); }
.plc-cal-filters { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.plc-cal-lbl { font-size: .7em; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--secondary-text-color); margin: 0 4px 0 8px; }
.plc-cal-lbl:first-child { margin-left: 0; }
.plc-cal-pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--divider-color, #444); background: none;
  color: var(--primary-text-color); font: inherit; font-size: .8em; cursor: pointer; }
.plc-cal-pill.on { border-color: var(--plc-a); background: color-mix(in srgb, var(--plc-a) 14%, transparent); }
.plc-cal-dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.plc-cal-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.plc-cal-dow { text-align: center; font-size: .7em; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--secondary-text-color); padding: 4px 0; }
.plc-cal-cell { min-height: 104px; padding: 4px; border-radius: 8px; background: var(--plc-bg2); display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.plc-cal-cell.out { opacity: .45; }
.plc-cal-cell.today { box-shadow: inset 0 0 0 2px var(--plc-a); }
.plc-cal-num { align-self: flex-end; border: none; background: none; color: var(--secondary-text-color); font: inherit; font-size: .8em; font-weight: 700; cursor: pointer; padding: 0 2px; }
.plc-cal-cell.today .plc-cal-num { color: var(--plc-a); }
.plc-cal-evs { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.plc-cal-block { display: block; width: 100%; text-align: left; border: none; border-left: 3px solid var(--c); border-radius: 4px; padding: 3px 5px; font: inherit; font-size: .72em;
  font-weight: 600; color: var(--primary-text-color); background: color-mix(in srgb, var(--c) 26%, transparent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
.plc-cal-block span { opacity: .75; font-weight: 500; }
.plc-cal-block b, .plc-cal-card b { color: var(--c); }
.plc-cal-block.has { background: color-mix(in srgb, var(--c) 12%, transparent); }
.plc-cal-block:hover { filter: brightness(1.2); }
.plc-cal-more { border: none; background: none; color: var(--secondary-text-color); font: inherit; font-size: .7em; text-align: left; cursor: pointer; padding: 0 4px; }
.plc-cal-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.plc-cal-wcol { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 6px; border-radius: 10px; background: var(--plc-bg2); }
.plc-cal-wcol.today { box-shadow: inset 0 0 0 2px var(--plc-a); }
.plc-cal-whead { display: flex; align-items: baseline; gap: 6px; border: none; background: none; color: var(--secondary-text-color); font: inherit; cursor: pointer; padding: 0 2px 4px; }
.plc-cal-whead b { font-size: 1.3em; color: var(--primary-text-color); }
.plc-cal-wcol.today .plc-cal-whead b { color: var(--plc-a); }
.plc-cal-wcol .plc-ci { flex-direction: column; align-items: stretch; gap: 6px; }
.plc-cal-wcol .plc-ci.img-poster .plc-ci-poster { width: 100%; }
.plc-cal-wcol .plc-ci-txt { padding-right: 0; }
.plc-cal-empty { color: var(--secondary-text-color); text-align: center; opacity: .5; }
.plc-cal-poster { flex: none; width: 40px; aspect-ratio: 2 / 3; border-radius: 4px; background: #222 center / cover no-repeat; display: flex; align-items: center; justify-content: center; }
.plc-cal-txt { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding-right: 18px; }
.plc-cal-txt .plc-t { font-size: .88em; }
.plc-cal-txt .plc-s { font-size: .76em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-cal-daylist { display: flex; flex-direction: column; gap: 8px; }
.plc-cal-daylist .plc-cal-txt .plc-t { font-size: 1.05em; }
.plc-cq { position: relative; }
.plc-info-art { aspect-ratio: auto; min-height: 230px; }
.plc-info-art.noart { min-height: 170px; background: linear-gradient(135deg, var(--plc-bg2), #000); }
.plc-info-art::after { inset: 0; background: linear-gradient(rgba(0,0,0,.15), rgba(0,0,0,.35) 35%, rgba(0,0,0,.9)); }
.plc-info .plc-eyebrow { color: var(--plc-a); text-shadow: 0 1px 6px rgba(0,0,0,.9); }
.plc-info .plc-eyebrow ha-icon { --mdc-icon-size: 14px; }
.plc-info-sub { color: rgba(255,255,255,.88); font-size: 1.02em; text-shadow: 0 1px 6px rgba(0,0,0,.9); margin-top: 2px; }
.plc-info .plc-rates { gap: 8px; margin-top: 8px; }
.plc-rate.big, .plc-fact { font-size: .98em; padding: 4px 10px; border-radius: 7px; background: rgba(0,0,0,.6); font-weight: 600; }
.plc-rate.big b { font-weight: 800; }
.plc-fact { display: inline-flex; align-items: center; gap: 5px; color: #fff; }
.plc-fact ha-icon { --mdc-icon-size: 16px; }
.plc-info .plc-av { font-size: .85em; padding: 3px 8px; }
.plc-cq .plc-info-art { border-radius: 16px 16px 0 0; }
.plc-info .plc-detail-ttl { flex: 1; }
.plc-info .plc-rates { align-items: center; }
.plc-info-se { color: #fff; font-size: .98em; text-shadow: 0 1px 6px rgba(0,0,0,.9); margin-right: 4px; }
.plc-info-status { flex: none; align-self: flex-end; justify-content: flex-end; margin: 0; }
.plc-side-info .plc-info-sub { color: var(--secondary-text-color); text-shadow: none; }
.plc-np-facts.withshow { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(0, 1fr); align-items: center; width: 100%; gap: 8px; }
.plc-np-facts.withshow .plc-info-sub { grid-column: 2; min-width: 0; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }   /* centred on the panel */
.plc-np-facts.withshow > .plc-np-showchip { grid-column: 3; justify-self: end; }
.plc-chip.plc-np-showchip { flex: none; margin-left: auto; font-size: .72em; padding: 3px 9px; gap: 4px; min-height: 0; }
.plc-chip.plc-np-showchip ha-icon { --mdc-icon-size: 14px; }
.plc-np-showchip[data-movemenu] ha-icon { margin-left: 2px; }
.plc-np-facts { justify-content: center; align-items: center; gap: 8px; margin: 6px 0 2px; display: flex; flex-wrap: wrap; }
.plc-np-facts > .plc-info-sub { margin: 0; }
.plc-side-info .plc-np-ctl { padding-bottom: 18px; }   /* room under the bottom row of buttons */
.plc-side-info { position: relative; font-size: calc(100% + 3px); }
.plc-np-rates { position: absolute; top: 10px; left: 12px; display: flex; gap: 6px; flex-wrap: wrap; max-width: 30%; }
.plc-np-rates .plc-rate.big { background: var(--plc-bg2); color: var(--primary-text-color); }
.plc.phone .plc-np-rates { position: static; justify-content: center; max-width: none; order: -1; }
.plc-np-top { order: -1; display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 30px; }
.plc-np-top .plc-np-rates { position: static; order: 0; justify-content: flex-start; max-width: none; }
.plc-np-top .plc-np-showchip { margin-left: auto; }
.plc-np-app { position: absolute; right: 14px; bottom: 14px; color: var(--secondary-text-color); font-size: .95em; }
.plc-times.mid { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; font-size: .85em; }
.plc-times.mid > :first-child { text-align: left; } .plc-times.mid > :last-child { text-align: right; }
.plc-times.mid .plc-np-run { font-size: 1.15em; background: var(--plc-bg2); color: var(--primary-text-color); }
.plc-side-info .plc-np-ctl.center { gap: 16px; margin-top: 14px; }
.plc-skipslot { display: flex; justify-content: center; min-height: 0; }
.plc-skipslot:empty { display: none; }
.plc-skipmk { border-color: var(--plc-a); color: var(--plc-a); margin-top: 6px; }
.plc-np-facts .plc-rate.big, .plc-np-facts .plc-fact { background: var(--plc-bg2); color: var(--primary-text-color); }
.plc-cal-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.plc-cal-chip { padding: 2px 8px; border-radius: 999px; font-size: .75em; font-weight: 600; color: var(--c); background: color-mix(in srgb, var(--c) 18%, transparent); }
.plc-note { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; padding: 8px 12px; border-radius: 10px; font-size: .88em;
  background: color-mix(in srgb, var(--plc-a) 14%, transparent); border-left: 3px solid var(--plc-a); }
.plc-note.err { background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent); border-left-color: var(--error-color, #db4437); }
.plc-note span { flex: 1 1 auto; min-width: 0; }
.plc-note ha-icon { flex: none; --mdc-icon-size: 20px; }
/* page menu styles: one layout; colors per preset (--pm-*), user colors on top (--pmu-*); shadow, glow and gradient lines computed per card */
.plc-tabs.pm { gap: var(--pm-gap, 4px); align-items: stretch; padding: var(--pm-pad, 0px);
  margin: calc(10px - var(--pm-pad, 0px)) calc(-1 * var(--pm-pad, 0px)) calc(8px - var(--pm-pad, 0px)); }
.plc-footer .plc-tabs.pm { margin: calc(-1 * var(--pm-pad, 0px)); }
.plc.onerow .plc-hl:has(.plc-tabs.pm) { overflow: visible; }
.plc-tabs.pm .plc-tab { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: var(--pm-h, 36px); padding: 0 12px;
  border-radius: var(--pm-r, 8px); font-size: var(--pm-fs, 14px); font-weight: var(--pm-fw, 600); line-height: 1.1; box-sizing: border-box;
  color: var(--pmu-c, var(--pm-c)); background-color: var(--pmu-bg, var(--pm-bg)); border: var(--pm-bw, 0) solid var(--pmu-bc, var(--pm-bc, transparent));
  background-image: var(--pm-gi, none); background-position: var(--pm-gp, 0 0); background-size: var(--pm-gs, auto); background-repeat: no-repeat;
  box-shadow: var(--pm-bs, none); -webkit-backdrop-filter: var(--pm-blur, none); backdrop-filter: var(--pm-blur, none); transition: background-color .15s, color .15s, box-shadow .15s; }
.plc-tabs.pm.pm-above .plc-tab { flex-direction: column; gap: 3px; padding: 4px 10px; }
.plc-tabs.pm .plc-tab ha-icon { --mdc-icon-size: var(--pm-is, 18px); color: var(--pmu-ic, var(--pm-ic, currentColor)); flex: none; }
.plc-tab-n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 12em; }
.plc-tabs.pm .plc-tab.on { color: var(--pmu-ac, var(--pm-ac)); background-color: var(--pmu-abg, var(--pm-abg)); border-color: var(--pmu-abc, var(--pm-abc, var(--pmu-bc, var(--pm-bc, transparent))));
  background-image: var(--pm-gia, var(--pm-gi, none)); box-shadow: var(--pm-bsa, none); }
.plc-tabs.pm .plc-tab.on ha-icon { color: var(--pmu-aic, var(--pm-aic, currentColor)); }
.pm-standard { --pm-c: var(--secondary-text-color); --pm-ac: var(--plc-a); --pm-ic: var(--secondary-text-color); --pm-aic: var(--plc-a); --pm-bg: transparent; --pm-abg: transparent; }
.pm-underline { --pm-c: var(--secondary-text-color); --pm-ac: var(--primary-text-color); --pm-bg: transparent; --pm-abg: var(--plc-bg2); }
.pm-pill { --pm-c: var(--primary-text-color); --pm-ac: var(--text-primary-color, #fff); --pm-ic: var(--secondary-text-color); --pm-aic: var(--text-primary-color, #fff); --pm-bg: var(--plc-bg2); --pm-abg: var(--plc-a); }
.pm-outline { --pm-c: var(--primary-text-color); --pm-ac: var(--primary-text-color); --pm-ic: var(--secondary-text-color); --pm-aic: var(--plc-a); --pm-bg: transparent;
  --pm-abg: color-mix(in srgb, var(--plc-a) 16%, transparent); --pm-bc: var(--divider-color, #555); --pm-abc: var(--plc-a); }
.pm-glass { --pm-c: var(--primary-text-color); --pm-ac: var(--primary-text-color); --pm-ic: var(--secondary-text-color); --pm-aic: var(--plc-a); --pm-bg: rgba(255,255,255,.07);
  --pm-abg: rgba(255,255,255,.16); --pm-bc: rgba(255,255,255,.16); --pm-abc: rgba(255,255,255,.3); --pm-blur: blur(10px) saturate(1.3); }
.pm-neon { --pm-c: var(--secondary-text-color); --pm-ac: var(--primary-text-color); --pm-ic: var(--plc-a); --pm-aic: var(--plc-a); --pm-bg: transparent;
  --pm-abg: color-mix(in srgb, var(--plc-a) 10%, transparent); }
@media (prefers-reduced-motion: reduce) { .plc-tabs.pm .plc-tab { transition: none; } }
.plc.plc-still *, .plc.plc-still *::before, .plc.plc-still *::after { animation: none !important; transition: none !important; }
.plc-msg { color: var(--secondary-text-color); font-size: .9em; padding: 12px 2px; }
.plc-msg.err { color: var(--error-color, #f44336); }
.plc-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.plc.tablet .plc-body.with-detail { grid-template-columns: minmax(0, 1fr) minmax(280px, 34%); }
.plc-grid { display: grid; grid-template-columns: repeat(var(--plc-across, 6), minmax(0, 1fr)); gap: 14px 12px; }
.plc.phone .plc-grid { gap: 10px 8px; }
.plc-tile { position: relative; border: none; background: none; padding: 0; text-align: left; min-width: 0; }
.plc-poster { position: relative; aspect-ratio: 2 / 3; width: 100%; border-radius: var(--plc-r); background: var(--plc-bg2) center / cover no-repeat;
  overflow: hidden; display: flex; align-items: center; justify-content: center; color: var(--secondary-text-color); font-size: .75em; text-align: center; }
.plc.shadows .plc-poster { box-shadow: 0 4px 14px rgba(0,0,0,.45); }
.plc-tile.sel .plc-poster { outline: 2px solid var(--plc-a); outline-offset: 2px; }
.plc-play { position: absolute; right: 8px; bottom: 8px; width: 38px; height: 38px; border-radius: 50%; border: none; display: flex; align-items: center;
  justify-content: center; background: var(--plc-a); color: var(--plc-on-a, #fff); opacity: .92; box-shadow: 0 2px 8px rgba(0,0,0,.5); }
.plc-play ha-icon { --mdc-icon-size: 22px; }
.plc-badge { position: absolute; top: 6px; left: 6px; padding: 2px 6px; border-radius: 4px; font-size: .68em; font-weight: 700; letter-spacing: .04em;
  text-transform: uppercase; background: var(--plc-flag-c, var(--plc-a)); color: var(--plc-on-flag, var(--plc-on-a, #fff)); }
.plc-t { margin-top: 6px; font-size: var(--plc-title-px, 14px); font-weight: var(--plc-title-w, 700); line-height: 1.25; color: var(--plc-title-c, var(--primary-text-color));
  overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.plc-s { font-size: var(--plc-line-px, 12px); color: var(--plc-line-c, var(--secondary-text-color)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plc.tshadow .plc-t, .plc.tshadow .plc-s { text-shadow: 0 1px 3px rgba(0,0,0,.8); }
.plc-sentinel { height: 30px; }
.plc-sec { margin: 4px 0 16px; }
.plc-sec-h { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; font-size: var(--plc-sec-px, 12px); font-weight: 800; letter-spacing: .14em; text-transform: uppercase;
  color: var(--plc-a); }
.plc-sec-h .n { color: var(--secondary-text-color); letter-spacing: .04em; }
.plc-row { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 6px; scroll-snap-type: x proximity; }
/* poster tiles are buttons: stretched to the tallest in the row they centre their content, so posters with fewer
   text lines sat lower. Keep every tile at its own height, at the top. */
.plc-row, .plc-grid { align-items: flex-start; }
.plc-row > .plc-tile { flex: 0 0 calc((100% - (var(--plc-across, 6) - 1) * 12px) / var(--plc-across, 6) - 4px); scroll-snap-align: start; }
.plc-row.fanart > .plc-tile { flex: 0 0 calc((100% - (var(--plc-across-fan, 3) - 1) * 12px) / var(--plc-across-fan, 3) - 4px); }
.plc-row.fanart .plc-poster, .plc-grid.fanart .plc-poster { aspect-ratio: 16 / 9; }
.plc-grid.fanart { grid-template-columns: repeat(var(--plc-across-fan, 3), minmax(0, 1fr)); }
.plc.phone .plc-tvs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; max-width: 100%; }
/* looks on rows and grids */
.plc-ttype { display: none; position: absolute; right: 8px; bottom: 54px; --mdc-icon-size: 18px; color: #fff; filter: drop-shadow(0 1px 2px rgba(0,0,0,.9)); z-index: 2; }
.lk-type .plc-ttype { display: block; }
.lk-bordered .plc-poster, .lk-bordered .plc-sess, .lk-bordered .plc-lrow { border-left: 4px solid var(--plc-a); }
.lk-nostatus .plc-watched { display: none; }
.lk-hide-title .plc-t, .lk-hide-info .plc-s.l1, .lk-hide-when .plc-s.l2, .lk-hide-meta .plc-s.l3, .lk-hide-extra .plc-s.l4, .lk-hide-extra .plc-s.l5 { display: none; }
.plc-poster.fade { background-color: #0d0d0d; }
.plc-fadeimg { position: absolute; top: 0; right: 0; bottom: 0; width: var(--plc-fade-w, 62%); background: center / cover no-repeat; border-radius: inherit;
  -webkit-mask-image: linear-gradient(to right, transparent var(--plc-fade-s, 0%), rgb(0 0 0 / .04) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .15), rgb(0 0 0 / .15) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .3), rgb(0 0 0 / .35) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .45), rgb(0 0 0 / .6) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .6), rgb(0 0 0 / .82) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .75), rgb(0 0 0 / .95) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .9), #000 calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%)));
  mask-image: linear-gradient(to right, transparent var(--plc-fade-s, 0%), rgb(0 0 0 / .04) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .15), rgb(0 0 0 / .15) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .3), rgb(0 0 0 / .35) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .45), rgb(0 0 0 / .6) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .6), rgb(0 0 0 / .82) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .75), rgb(0 0 0 / .95) calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%) * .9), #000 calc(var(--plc-fade-s, 0%) + var(--plc-fade-d, 45%))); }
.plc-poster.fade .plc-fan-text { background: none; right: calc(var(--plc-fade-w, 62%) - 30%); top: 0; display: flex; flex-direction: column; justify-content: center; }
.plc-sess.fan { background-size: cover; background-position: center; }
.plc-sess.fan .plc-t, .plc-sess.fan .plc-s { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
.plc-fan-text .plc-t { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; white-space: normal; margin-top: 0; }
.plc-fan-text { max-height: 100%; overflow: hidden; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-end; }
.plc-fan-text { position: absolute; left: 0; right: 0; bottom: 0; padding: 22px 10px 8px; text-align: left;
  background: none; }
/* Fanart text backdrop: a gradient layer over the image (direction, reach, opacity), a box only behind the text, or none */
.plc-fanshade { position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  background: var(--plc-fanbg, linear-gradient(to top, rgb(0 0 0 / .9) 0%, rgb(0 0 0 / .63) 29%, rgb(0 0 0 / 0) 65%)); }
.lk-tbg-box .plc-fanshade, .lk-tbg-none .plc-fanshade { display: none; }
.lk-tbg-box .plc-fan-text { left: 8px; right: auto; bottom: 8px; max-width: calc(100% - 16px); padding: 8px 10px; background: none; isolation: isolate; overflow: visible; }
.lk-tbg-box .plc-fan-text::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: 8px; background: rgb(0 0 0 / var(--plc-fanbg-a, .9));
  filter: blur(var(--plc-fanbg-blur, 0px)); -webkit-mask-image: var(--plc-boxmask, none); mask-image: var(--plc-boxmask, none); }
.plc-fan-text .plc-t, .plc-fan-text .plc-s { color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.85); }
.plc-fan-text .plc-s { color: rgba(255,255,255,.75); }
.plc-hero { position: relative; display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 0; border-radius: calc(var(--plc-r) + 4px);
  overflow: hidden; background: var(--plc-bg2); min-height: 200px; }
.plc-hero-img { background: center / cover no-repeat; min-height: 200px; }
.plc-hero-info { padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.plc-eyebrow { font-size: .7em; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: var(--plc-a); }
.plc-big { font-size: 1.5em; font-weight: 800; line-height: 1.15; margin: 0; overflow-wrap: anywhere; }
.plc-meta { color: var(--secondary-text-color); font-size: .9em; }
.plc-pager { display: flex; gap: 6px; align-items: center; margin-top: auto; font-size: .8em; color: var(--secondary-text-color); }
.plc-btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.plc-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 16px; border-radius: 999px; border: 1px solid var(--divider-color, #555);
  background: transparent; font-weight: 700; font-size: .92em; }
.plc-btn.main { background: var(--plc-a); border-color: var(--plc-a); color: var(--plc-on-a, #fff); font-weight: 600; flex: 1 1 auto; }
.plc-btn:disabled { opacity: .45; cursor: default; }
.plc-icon-btn { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--divider-color, #555); background: transparent;
  display: inline-flex; align-items: center; justify-content: center; flex: none; }
.plc-detail { border-radius: calc(var(--plc-r) + 4px); background: var(--plc-bg2); overflow: hidden; align-self: start; position: sticky; top: 0; }
/* tablets: the details panel stays in view while the library scrolls (below the dashboard's header; its own scroll when tall) */
.plc.tablet .plc-body.with-detail .plc-detail { top: calc(var(--header-height, 56px) + 8px); max-height: calc(var(--plc-vh, 100vh) - var(--header-height, 56px) - 16px); overflow-y: auto; scrollbar-width: thin; }
.plc.tablet .plc-detail-slot { align-self: stretch; }
.plc.side.fit .plc-body.with-detail .plc-detail { top: 0; max-height: calc(var(--plc-vh, 100dvh) - var(--plc-offset, 80px) - 8px); }
.plc-detail-img { aspect-ratio: 16 / 10; background: center / cover no-repeat; position: relative; }
.plc-detail-img .plc-big { position: absolute; left: 14px; right: 14px; bottom: 12px; color: #fff; text-shadow: 0 2px 10px rgba(0,0,0,.9); }
.plc-detail-img::after { content: ''; position: absolute; inset: 40% 0 0 0; background: linear-gradient(transparent, rgba(0,0,0,.75)); pointer-events: none; }
.plc-detail-head { z-index: 1; }
.plc-detail-close { z-index: 2; }
.plc-detail-body { padding: 12px 14px 16px; display: flex; flex-direction: column; gap: 8px; }
.plc-detail-close { position: absolute; top: 8px; right: 8px; background: rgba(0,0,0,.55); border: none; color: #fff; }
.plc.phone .plc-detail { position: fixed; inset: 0; z-index: 8; border-radius: 0; overflow-y: auto; background: var(--card-background-color, var(--ha-card-background, #1c1c1c)); }
.plc.phone .plc-detail .plc-btns { position: sticky; bottom: 0; padding: 10px 0 4px; background: inherit; }
.plc-eps { display: flex; flex-direction: column; gap: 2px; }
.plc-eps [data-eplist] { display: flex; flex-direction: column; gap: 2px; max-height: 50vh; overflow-y: auto; }
.plc-target { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.plc-target .plc-sp { flex: 1; }
.plc-firstrow { gap: 8px; }
.plc-target .plc-act ha-icon { --mdc-icon-size: 16px; }
.plc.phone .plc-eps { max-height: none; }
.plc-ep { display: flex; align-items: center; gap: 8px; padding: 7px 4px; border-bottom: 1px solid var(--divider-color, #333); font-size: .9em; }
.plc-ep span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-ep .plc-icon-btn { width: 32px; height: 32px; }
.plc-np { position: relative; border-radius: calc(var(--plc-r) + 4px); overflow: hidden; margin-bottom: 12px; background: #000; color: #fff; }
.plc-np-bg { position: absolute; inset: 0; background: center / cover no-repeat; opacity: .35; filter: blur(2px); }
.plc-np-in { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 16px; padding: 14px 16px; align-items: center; }
.plc-np-art { width: 92px; aspect-ratio: 2 / 3; border-radius: 8px; background: rgba(255,255,255,.08) center / cover no-repeat; }
.plc-np .plc-meta { color: rgba(255,255,255,.75); }
.plc-np .plc-icon-btn, .plc-np .plc-btn { border-color: rgba(255,255,255,.35); color: #fff; }
.plc-np-ctl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.plc-np-ctl .plc-icon-btn { width: calc(40px * var(--np-s, 1)); height: calc(40px * var(--np-s, 1)); --mdc-icon-size: calc(20px * var(--np-s, 1)); }
.plc-np-ctl .big { width: calc(52px * var(--np-s, 1) * var(--np-ps, 1)); height: calc(52px * var(--np-s, 1) * var(--np-ps, 1)); background: var(--plc-a); border-color: var(--plc-a); color: var(--plc-on-a, #fff); }
.plc-np-ctl .big ha-icon { --mdc-icon-size: calc(28px * var(--np-s, 1) * var(--np-ps, 1)); }
.plc-np-ctl.center { flex-direction: column; align-items: stretch; }
.plc-np-row { display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; }
.plc-np-row.sym { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); flex-wrap: nowrap; }
.plc-np-row.sym > .l, .plc-np-row.sym > .r { display: flex; gap: 8px; align-items: center; min-width: 0; }
.plc-np-row.sym > .l { justify-content: flex-end; } .plc-np-row.sym > .r { justify-content: flex-start; }
.plc-bar { position: relative; height: 22px; display: flex; align-items: center; touch-action: none; }
.plc-bar.seek { cursor: pointer; }
.plc-bar-track { width: 100%; height: 5px; border-radius: 3px; background: rgba(255,255,255,.25); overflow: hidden; }
.plc-bar-fill { height: 100%; background: var(--plc-a); width: 0; }
.plc-times { display: flex; justify-content: space-between; font-size: .78em; color: rgba(255,255,255,.75); font-variant-numeric: tabular-nums; }
.plc.phone .plc-np.mini { position: sticky; bottom: 0; z-index: 6; margin: 10px calc(-1 * var(--plc-pad, 14px)) calc(-1 * var(--plc-pad, 14px)); border-radius: 0; }
.plc.phone .plc-np.mini .plc-np-in { grid-template-columns: auto minmax(0, 1fr) auto; padding: 8px 12px; gap: 10px; }
.plc.phone .plc-np.mini .plc-np-art { width: 40px; }
.plc.phone .plc-np.mini .plc-big { font-size: 1em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plc-ask { position: fixed; inset: 0; z-index: 30; background: rgba(0,0,0,.6); display: flex; align-items: center; justify-content: center; padding: 16px; }
.plc-ask-in { width: min(380px, 100%); box-sizing: border-box; display: grid; justify-items: center; gap: 8px; text-align: center; padding: 20px 18px 16px; border-radius: 16px;
  background: var(--card-background-color, var(--ha-card-background, #1c1c1c)); box-shadow: 0 10px 40px rgba(0,0,0,.5); }
.plc-ask-in > ha-icon { --mdc-icon-size: 40px; color: var(--plc-a); }
.plc-ask-in > b { font-size: 1.15em; }
.plc-ask-in > p { margin: 0; opacity: .8; line-height: 1.4; }
.plc-ask-in .plc-btns { width: 100%; justify-content: center; }
.plc-mkpops { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 31; display: flex; flex-direction: column; gap: 6px; width: min(460px, calc(100% - 24px)); pointer-events: none; }
.plc-mkpop { pointer-events: auto; display: flex; gap: 10px; align-items: flex-start; text-align: left; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--plc-a);
  background: var(--card-background-color, var(--ha-card-background, #1c1c1c)); color: var(--primary-text-color); box-shadow: 0 8px 28px rgba(0,0,0,.45); font: inherit; cursor: pointer; }
.plc-mkpop > ha-icon { color: var(--plc-a); --mdc-icon-size: 20px; flex: none; }
.plc-mkpop > span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.plc-mkpop small { color: var(--secondary-text-color); font-size: .85em; line-height: 1.35; }
.plc-sheet { position: fixed; inset: 0; z-index: 9; background: rgba(0,0,0,.6); display: flex; align-items: flex-end; justify-content: center; }
.plc.tablet .plc-sheet { align-items: center; }
.plc-sheet-in { width: min(520px, 100%); max-height: 90vh; overflow-y: auto; background: var(--card-background-color, var(--ha-card-background, #1c1c1c));
  border-radius: 16px 16px 0 0; padding: 0 0 14px; }
.plc.tablet .plc-sheet-in { border-radius: 16px; }
.plc-frame { width: 100%; aspect-ratio: 16 / 9; border: 0; display: block; background: #000; }
.plc-cards { display: grid; gap: 12px; margin-top: 8px; }

.plc-wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.plc.side .plc-wrap { grid-template-columns: minmax(260px, 32%) minmax(0, 1fr); }
.plc-content { min-width: 0; display: flex; flex-direction: column; }
.plc-side { align-self: start; position: sticky; top: 0; display: flex; flex-direction: column; gap: 12px; }
.plc-side[hidden] { display: none; }
.plc-side-card { position: relative; border-radius: calc(var(--plc-r) + 6px); overflow: hidden; background: #0b0b0b; color: #fff; }
.plc.side.fit .plc-wrap { height: calc(var(--plc-vh, 100dvh) - var(--plc-offset, 80px)); min-height: 360px; }
.plc.side.fit .plc-side { position: static; height: 100%; min-height: 0; overflow: hidden; }
.plc.side.fit .plc-side-card { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.plc.side.fit .plc-side-art { flex: 1 1 auto; min-height: 100px; aspect-ratio: auto; background-size: contain; background-color: #000; }
.plc.side.fit .plc-side-info { flex: none; }
.plc.side.fit .plc-playon { flex: 0 1 auto; min-height: 0; max-height: 38%; overflow-y: auto; }
.plc.side.fit .plc-content { height: 100%; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-right: 4px; }
.plc.side.fit .plc-top { position: sticky; top: 0; z-index: 5; background: var(--ha-card-background, var(--card-background-color, #1c1c1c)); padding-bottom: 4px; }
.plc-side-art { aspect-ratio: 2 / 3; background: rgba(255,255,255,.06) center / cover no-repeat; display: flex; align-items: center; justify-content: center;
  color: rgba(255,255,255,.45); font-size: .9em; }
.plc-side-info { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 6px; text-align: center; }
.plc-side-info .plc-big { font-size: 1.25em; }
.plc-side-info .plc-meta { color: rgba(255,255,255,.7); }
.plc-side-info .plc-np-ctl { justify-content: center; }
.plc-side-card .plc-icon-btn, .plc-side-card .plc-btn { border-color: rgba(255,255,255,.3); color: #fff; }
.plc-playon { border-radius: calc(var(--plc-r) + 6px); background: var(--plc-bg2); padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.plc-playon-h { font-size: .78em; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--plc-a); }
.plc-tvrow { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--divider-color, #444);
  background: transparent; text-align: left; width: 100%; }
.plc-tvrow.on { border-color: var(--plc-a); background: color-mix(in srgb, var(--plc-a) 14%, transparent); }
.plc-tvrow b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-tvrow small { color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 55%; }
  border-radius: calc(var(--plc-r) + 4px); }
.plc-prog { height: 4px; border-radius: 2px; background: rgba(0,0,0,.45); position: absolute; left: 6px; right: 6px; bottom: 6px; overflow: hidden; }
.plc-prog > div { height: 100%; background: var(--plc-a); }
.plc-watched { position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%; background: rgba(0,0,0,.6); color: #fff;
  display: flex; align-items: center; justify-content: center; }
.plc-watched ha-icon { --mdc-icon-size: 16px; }
.plc-watch { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 6px; }
.plc.phone .plc-watch > .plc-sess:only-child { flex: 1 1 auto; }   /* a lone Watching now card fills the phone's width */
.plc-sess { flex: 0 0 260px; display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 10px; padding: 8px; border-radius: 12px; background: var(--plc-bg2); }
.plc-sess.tap { position: relative; border: 1px solid transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; padding-right: 34px; }
.plc-sess.tap:hover, .plc-sess.tap:focus-visible { border-color: var(--plc-a); outline: none; }
.plc-sess-go { position: absolute; top: 8px; right: 8px; --mdc-icon-size: 18px; color: var(--secondary-text-color); }
.plc-movebtn { align-self: center; margin-top: 4px; }
.plc-libwatch { margin-bottom: 14px; }
.plc-watch.pop { flex-direction: column; overflow: visible; }
.plc-watch.pop .plc-sess { flex: none; width: min(420px, 80vw); }
.plc-sess-art { aspect-ratio: 2 / 3; border-radius: 6px; background: rgba(127,127,127,.2) center / cover no-repeat; }
.plc-sess-art.app { position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; color: var(--secondary-text-color); }
.plc-sess-art.app i { position: absolute; inset: 0; background: center / cover no-repeat; }
.plc-sess .plc-bar-track { height: 4px; background: color-mix(in srgb, var(--primary-text-color) 18%, transparent); margin-top: 6px; }
.plc-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--plc-li-w, 340px)), 1fr)); gap: 12px; }
.plc-li { position: relative; display: block; width: 100%; min-height: var(--plc-li-h, 150px); padding: 0; text-align: left; overflow: hidden; color: inherit;
  border-radius: var(--plc-radius, 10px); border: 2px solid var(--plc-li-bd, #000); background: var(--plc-li-bg, #0d0d0d); }
.plc.shadows .plc-li { box-shadow: 0 4px 12px rgba(0,0,0,.5); }
.plc-li-img { position: absolute; top: 0; right: 0; bottom: 0; width: 60%; background: center / cover no-repeat;
  -webkit-mask-image: linear-gradient(to right, transparent, #000 40%); mask-image: linear-gradient(to right, transparent, #000 40%); }
.plc-li-text { position: relative; padding: 10px 14px; max-width: 64%; display: flex; flex-direction: column; gap: 0; line-height: 1.3; }
.plc-li .plc-t { margin: 0; -webkit-line-clamp: 1; color: var(--plc-title-c, #d3d3d3); }
.plc-li .plc-s { color: var(--plc-line-c, #9a9a9a); }
.plc-facts { position: absolute; z-index: 3; display: flex; gap: 4px; align-items: center; --mdc-icon-size: var(--plc-fact-px, 20px); }
.plc-facts.li { top: 8px; right: 8px; flex-direction: row-reverse; }
.plc-facts.tile { top: 6px; right: 6px; flex-wrap: wrap; justify-content: flex-end; max-width: calc(100% - 12px); }
.plc-facts.li.bot { top: auto; bottom: 8px; }
.plc-li:has(.plc-play) .plc-facts.li.bot { right: 64px; }
.plc-facts.tile.bot { top: auto; bottom: 8px; }
.plc-poster:has(.plc-play) .plc-facts.tile.bot, .plc-poster:has(.plc-play) .plc-badge.bot { bottom: 52px; }
.plc-badge.r { left: auto; right: 6px; }
.plc-badge.bot { top: auto; bottom: 8px; }
.plc-li-info.bot { top: auto; bottom: 8px; }
.plc-li-flag.bot { top: auto; bottom: 0; border-width: 46px 46px 0 0; }
.plc-li:has(.plc-play) .plc-li-info.bot, .plc-li:has(.plc-play) .plc-li-flag.bot { right: 56px; }
.plc-flagi { display: inline-flex; align-items: center; gap: 3px; padding: 3px; border-radius: 6px; background: rgba(0,0,0,.55); color: var(--plc-flag-c, var(--plc-a)); }
.plc-flagi.labels { padding: 2px 8px; border-radius: 999px; background: rgba(0,0,0,.65); filter: none; font-size: calc(var(--plc-fact-px, 20px) * .6); font-weight: 700;
  --mdc-icon-size: calc(var(--plc-fact-px, 20px) * .7); border: 1px solid color-mix(in srgb, var(--plc-flag-c, var(--plc-a)) 60%, transparent); }
.plc-flagi.go { cursor: pointer; }
.plc-flagi.go:hover { filter: brightness(1.25); }
.plc-li-info { position: absolute; top: 8px; right: 8px; z-index: 2; --mdc-icon-size: 22px; color: var(--plc-flag-c, var(--plc-a)); filter: drop-shadow(0 1px 3px rgba(0,0,0,.8)); }
.plc-li-flag { position: absolute; top: 0; right: 0; width: 0; height: 0; border-style: solid; border-width: 0 46px 46px 0;
  border-color: transparent var(--plc-flag-c, var(--plc-a)) transparent transparent; }
.plc-li.poster { display: grid; grid-template-columns: calc(var(--plc-li-h, 144px) * 2 / 3) minmax(0, 1fr); min-height: var(--plc-li-h, 0); }
.plc-s.l1 { font-weight: var(--plc-l1-w, 400); font-size: var(--plc-l1-px, var(--plc-line-px, 12px)); color: var(--plc-l1-c, var(--plc-line-c, var(--secondary-text-color))); }
.plc-s.l2 { font-weight: var(--plc-l2-w, 400); font-size: var(--plc-l2-px, var(--plc-line-px, 12px)); color: var(--plc-l2-c, var(--plc-line-c, var(--secondary-text-color))); }
.plc-s.l3 { font-weight: var(--plc-l3-w, 400); font-size: var(--plc-l3-px, var(--plc-line-px, 12px)); color: var(--plc-l3-c, var(--plc-line-c, var(--secondary-text-color))); }
.plc-s.l4, .plc-s.l5 { font-weight: var(--plc-l4-w, 400); font-size: var(--plc-l4-px, var(--plc-line-px, 12px)); color: var(--plc-l4-c, var(--plc-line-c, var(--secondary-text-color))); }
.plc-li .plc-s.l1 { color: var(--plc-l1-c, var(--plc-line-c, #9a9a9a)); } .plc-li .plc-s.l2 { color: var(--plc-l2-c, var(--plc-line-c, #9a9a9a)); }
.plc-li .plc-s.l3 { color: var(--plc-l3-c, var(--plc-line-c, #9a9a9a)); } .plc-li .plc-s.l4, .plc-li .plc-s.l5 { color: var(--plc-l4-c, var(--plc-line-c, #9a9a9a)); }
.plc-sec-bar .name.caps, .plc-sec-h .name.caps { font-size: var(--plc-sec-px, 12px); font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--plc-a); }
.plc-sec-h .name.plain { font-size: 16px; font-weight: 400; letter-spacing: 0; text-transform: none; color: var(--primary-text-color); }
.plc-sec-h > ha-icon { color: var(--plc-a); }
.plc-sec-h .plc-kchips { margin-left: auto; display: flex; gap: 4px; }
.plc-sec-bar .plc-kchips { display: flex; gap: 4px; }
.plc-kchips .plc-chip { padding: 3px 10px; font-size: .78em; }
/* header chips: an outline only (no fill); grey when off. Cycle on: the theme's icon colour; Movies / TV on: the accent */
.plc-chip.plc-cycle, .plc-chip.plc-kchip { background: transparent; color: var(--disabled-text-color, #888); border-color: var(--disabled-text-color, #666); }
.plc-chip.plc-cycle.on { background: transparent; color: var(--state-icon-color, var(--plc-a)); border-color: var(--state-icon-color, var(--plc-a)); }
.plc-chip.plc-kchip.on { background: transparent; color: var(--plc-a); border-color: var(--plc-a); }
.plc-chip.plc-cycle.icononly, .plc-chip.plc-kchip.icononly { padding: 3px 7px; }
.plc-li.poster .plc-li-img { position: static; width: auto; aspect-ratio: 2 / 3; -webkit-mask-image: none; mask-image: none; }
.plc-li.poster .plc-li-text { max-width: none; }
/* rows with an Item height: each poster / fanart that tall, its width from the shape (Items to show then don't size them) */
.plc-sec-body.sized .plc-row > .plc-tile.plc-tile {   /* Size: the automatic width (Items to show) times Size; the row scrolls */
  flex: 0 0 calc(((100% - (var(--plc-show, 5) - 1) * 12px) / var(--plc-show, 5) - 4px) * var(--plc-size, 1)); }
.plc-sec-body.sized .plc-row { overflow-x: auto; }
/* Continue watching's banner with a Size: smaller or bigger, the same shape inside (the picture 16:9, the text and
   buttons scaled); when the info side gets narrow, it drops the less needed bits rather than cut them */
.plc-hero.fixh { height: var(--plc-li-h); min-height: 0; grid-template-columns: min(calc(var(--plc-li-h) * 16 / 9), 62%) minmax(0, 1fr); font-size: calc(1em * var(--plc-size, 1)); }
.plc-hero.fixh .plc-hero-img { min-height: 0; }
.plc-hero.fixh .plc-hero-info { overflow: hidden; padding: calc(16px * var(--plc-size, 1)) calc(18px * var(--plc-size, 1)); gap: calc(6px * var(--plc-size, 1)); }
.plc-hero.fixh .plc-btn { padding: calc(9px * var(--plc-size, 1)) calc(16px * var(--plc-size, 1)); }
.plc-hero.fixh ha-icon { --mdc-icon-size: calc(20px * var(--plc-size, 1)); }
.plc-hero.fixh .plc-icon-btn { width: calc(40px * var(--plc-size, 1)); height: calc(40px * var(--plc-size, 1)); }
.plc-hero-info { container-type: inline-size; }
/* Banner picture on top: the whole picture (16:9) above the text; with a fixed height the picture takes what's left above the text */
.plc-sec.banner { container-type: inline-size; }
.plc-hero.top { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto; }
.plc-hero.top .plc-hero-img { height: min(calc(100cqw * 9 / 16), 340px); min-height: 0; }   /* the whole picture, up to 340 px tall */
/* a Top banner's picture is cropped top and bottom when its box is wider than the picture: by default near the top stays
   in view (heads, title logos), so the crop comes off the bottom; Picture position: Top / Center / Bottom */
.plc-hero.top.pos-top .plc-hero-img { background-position: center 20%; }
.plc-hero.top.pos-bottom .plc-hero-img { background-position: center 85%; }
.plc-hero.top.fixh { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
.plc-hero.top.fixh .plc-hero-img { height: auto; min-height: 0; }   /* fixed height: the picture fills what the text leaves */
.plc-hero.top.fixh .plc-hero-info { overflow: visible; padding: calc(10px * var(--plc-size, 1)) calc(16px * var(--plc-size, 1)) calc(12px * var(--plc-size, 1)); gap: calc(2px * var(--plc-size, 1)); }
.plc-hero.top.fixh .plc-meta { line-height: 1.3; }
.plc-hero.top.fixh .plc-big { line-height: 1.1; }
.plc-hero.top.fixh .plc-hero-info > .plc-pager { margin-top: calc(6px * var(--plc-size, 1)); }
/* wide (set by the fit when it lets the text be bigger): the buttons beside the title, the pager along the bottom */
.plc-hero.wide .plc-hero-info { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto repeat(3, auto) 1fr; align-content: start; column-gap: 1.2em; }
.plc-hero.wide .plc-hero-info > * { grid-column: 1; }
.plc-hero.wide .plc-hero-info > .plc-btns { grid-column: 2; grid-row: 1 / span 4; align-self: start; justify-content: flex-end; margin-top: 0; }
.plc-hero.wide .plc-hero-info > .plc-pager { grid-column: 1 / -1; margin-top: auto; align-self: end; }
.plc-hero-info .plc-pager { white-space: nowrap; }
/* Left and Top banners show the same things (buttons with their labels, pager, chips, View all): a narrow side wraps
   them and the fit (_fitBanners) sizes the text so it all fits, rather than hiding any */
.plc-hero-info .plc-pager { flex-wrap: wrap; row-gap: 6px; }
.plc-pg { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.plc-hero-info .plc-pager > .plc-viewall { margin-left: auto; }
/* Content Layout: sections sharing a row take their Width of it (between them they fill it); posters / fanart are sized
   from the whole row's width (cqw), so a narrower section shows fewer of them, the same size */
.plc-crow { display: flex; gap: 16px; align-items: flex-start; container-type: inline-size; }
.plc-crow.match { align-items: flex-start; }
.plc-crow > * { flex: 1 1 calc(var(--plc-secw, 100%) - var(--plc-gs, 0px)); min-width: 0; }
.plc-sec-body.fit .plc-row > .plc-tile.plc-tile { flex: 0 0 var(--plc-tw); }
.plc-sec-body.fit .plc-row { overflow-x: auto; }
.plc-sec-body.fith .plc-row > .plc-tile .plc-poster { aspect-ratio: auto; height: var(--plc-th); }   /* matched: the picture fills the row's height, cropped */
.plc-sec-body.fit.limit .plc-row { overflow-x: hidden; }
.plc-sec-body.fit .plc-row > .plc-tile > :is(.plc-t, .plc-s) { zoom: var(--plc-tz, 1); }   /* matched poster rows: text sized to leave the poster most of the row */
.plc-sec.tight .plc-sec-body.fit .plc-row > .plc-tile > .plc-s:is(.l3, .l4, .l5) { display: none; }
.plc-main.searching > .plc-crow { display: none; }
/* Content Layout spacing: top, between rows, bottom (no gap under the last row beyond it) */
.plc-main.lay { display: flow-root; padding-top: var(--plc-mt, 0px); }
.plc-main.lay > .plc-sec, .plc-main.lay > .plc-crow, .plc-main.lay > .plc-cards { margin-top: 0; margin-bottom: var(--plc-rgap, 20px); }
.plc-main.lay > .plc-crow > .plc-sec, .plc-main.lay > .plc-crow > .plc-cards { margin: 0; }
.plc-main.lay > :is(.plc-sec, .plc-crow, .plc-cards):last-child { margin-bottom: var(--plc-mb, 8px); }
/* Bottom margin is from the card's edge: the card's own padding and the rows' scrollbar room don't add to it */
.plc.homelay:not(:has(.plc-footer, .plc-np.mini)) { padding-bottom: 0; }
.plc-body:has(> .plc-main.lay) > .plc-detail-slot:empty { display: none; }   /* else its grid gap sits under the last row */
.plc-main.lay > :last-child .plc-row { padding-bottom: 0; }
/* an Item border colour on rows: a ring inside each poster */
.plc-row .plc-poster::before { content: ''; position: absolute; inset: 0; z-index: 1; border-radius: inherit; pointer-events: none;
  border: var(--plc-li-bdw, 0px) solid var(--plc-li-bd, transparent); }
/* Item height set: every item is that tall (poster, fanart and fade alike); text that doesn't fit is cut */
.plc-sec-body.fixh .plc-li { height: var(--plc-li-h); min-height: 0; }
.plc-sec-body.fixh .plc-li.poster { grid-template-rows: 100%; }
.plc-sec-body.fixh .plc-li.poster .plc-li-img { height: 100%; }
.plc-sec-body.fixh .plc-li-text { max-height: 100%; overflow: hidden; }
.plc-li .plc-play { right: 10px; bottom: 10px; }
.plc-sec-bar { display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 12px 8px 4px; margin: 0 0 10px; background: transparent;
  border: none; border-radius: 0; text-align: left; }
.plc-sec-h.div, .plc-sec-bar.div { border-bottom: 1px solid var(--plc-div-c, var(--plc-head-c, var(--plc-a))); padding-bottom: 6px; }
.plc-sec-h.caps-h, .plc-sec-bar.caps-h { --plc-head-c: var(--plc-a); }
.plc-sec-h.plain-h, .plc-sec-bar.plain-h { --plc-head-c: var(--primary-text-color); }
.plc-sec-bar > ha-icon:first-child { --mdc-icon-size: 30px; color: var(--disabled-text-color, #9e9e9e); }
.plc-sec-bar.has > ha-icon:first-child { color: var(--plc-a); }
.plc-sec-bar .name { flex: 1; font-size: 16px; }
.plc-sec-bar .n { color: var(--secondary-text-color); font-size: 14px; }
.plc-sec-bar .chev { transition: transform .2s; }
.plc-sec.closed .plc-sec-bar .chev { transform: rotate(-90deg); }
.plc-sec.closed .plc-sec-body { display: none; }
.plc-sec.closed .plc-watch, .plc-watch[hidden] { display: none; }
.plc-sec-h.tap { cursor: pointer; -webkit-user-select: none; user-select: none; }
.plc-sec-h > ha-icon { --mdc-icon-size: 18px; align-self: center; }
.plc-sec-h .chev { display: inline-block; font: inherit; font-size: 1.6em; color: inherit; line-height: .6; transform: rotate(90deg); transition: transform .2s; align-self: center; }
.plc-sec-h .chev.end { margin-left: auto; }
.plc-sec.closed .plc-sec-h .chev { transform: rotate(0deg); }
.plc-sec-body.limit .plc-row { overflow-x: hidden; }
.plc-sec-body.scroll .plc-row { overflow-x: auto; }
.plc-sec-body.limit .plc-row > .plc-tile, .plc-sec-body.scroll .plc-row > .plc-tile {
  flex: 0 0 calc((100% - (var(--plc-show, 5) - 1) * 12px) / var(--plc-show, 5) - 4px); }
.plc-sec-body.limit .plc-row { overflow-x: auto; }
.plc-sec-body.scroll .plc-list { grid-template-columns: minmax(0, 1fr); overflow-y: auto; scrollbar-width: thin;
  max-height: calc(var(--plc-show, 5) * (var(--plc-li-h, 150px) + 16px) - 12px); }
.plc-sec-body.limit .plc-list { grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--plc-li-w, 340px)), 1fr)); }
.plc-sec-body.auto .plc-row, .plc-sec-body.auto .plc-list { scrollbar-width: none; }
.plc-sec-body.fitall .plc-row, .plc-sec-body.fitall .plc-list { overflow: hidden; }
.plc-sec-body.fitall .plc-row > .plc-tile { flex: 1 1 0 !important; min-width: 0 !important; width: auto !important; max-width: none !important; }
/* auto-scroll moves a pixel or two at a time: snapping would pull it straight back */
.plc-sec-body.auto .plc-row, .plc-sec-body.auto .plc-list { scroll-snap-type: none; scroll-behavior: auto; }
.plc-sec-body.auto .plc-row::-webkit-scrollbar, .plc-sec-body.auto .plc-list::-webkit-scrollbar { display: none; }
.plc-btn, .plc-act, [data-cwmark] { position: relative; }
.plc-act.plc-hold, [data-cwmark].plc-hold { overflow: hidden; }
.plc-hold { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.plc-hold::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: rgb(255 255 255 / .35);
  animation: plc-holdfill var(--hold-ms, 2000ms) linear forwards; }
@keyframes plc-holdfill { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
.plc-fade { transition: opacity var(--plc-fade-ms, 1200ms) ease-in-out; }
/* the banner sliding to the next title (out one way, the next one in from the other side) */
.plc-sliding { overflow: hidden; }
.plc-slide { transition: transform var(--plc-fade-ms, 1200ms) ease-in-out, opacity var(--plc-fade-ms, 1200ms) ease-in-out; }
.plc-slide.to-left { transform: translateX(-100%); opacity: 0; } .plc-slide.from-left { transform: translateX(100%); opacity: 0; transition: none; }
.plc-slide.to-right { transform: translateX(100%); opacity: 0; } .plc-slide.from-right { transform: translateX(-100%); opacity: 0; transition: none; }
.plc-slide.to-up { transform: translateY(-100%); opacity: 0; } .plc-slide.from-up { transform: translateY(100%); opacity: 0; transition: none; }
.plc-slide.to-down { transform: translateY(100%); opacity: 0; } .plc-slide.from-down { transform: translateY(-100%); opacity: 0; transition: none; }
@media (prefers-reduced-motion: reduce) { .plc:not(.fullmotion) .plc-slide { transition: none; } }
.plc-fade.out { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .plc:not(.fullmotion) .plc-fade { transition: none; } }
.plc-main.searching > .plc-sec:not([data-sec="search"]), .plc-main.searching > .plc-cards { display: none; }
.plc-sec-h.slots, .plc-sec-bar.slots { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px; }
.slots > .sl { display: flex; align-items: center; gap: 8px; min-width: 0; }
.slots > .sl.l { justify-content: flex-start; } .slots > .sl.c { justify-content: center; } .slots > .sl.r { justify-content: flex-end; }
.plc-sec-tt { display: inline-flex; align-items: baseline; gap: 8px; min-width: 0; }
.plc-sec-h.slots.noc, .plc-sec-bar.slots.noc { grid-template-columns: minmax(0, 1fr) 0 auto; }
.plc-sec-tt .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.plc-sec-tt > ha-icon { align-self: center; }
.slots .plc-kchips, .slots .plc-viewall { margin-left: 0; }
.plc-viewall { margin-left: auto; border: none; background: none; color: var(--secondary-text-color); font-size: .9em; letter-spacing: .04em; }
/* Recently Added's View all is a button (the page's own button style won over it): the same look as every other */
.plc .plc-viewall { padding: 0; color: var(--secondary-text-color); font: inherit; font-size: calc(var(--plc-sec-px, 12px) * .9); font-weight: 800;
  letter-spacing: .04em; text-transform: uppercase; }
.plc-top { display: block; margin-bottom: 8px; }
/* a header / footer row: left and right columns of equal width, the middle exactly in the center; items wrap inside their own column */
.plc-hrow { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(0, 1fr); align-items: center; gap: 10px; }
.plc.phone .plc-hrow { display: flex; flex-direction: column; align-items: stretch; gap: 8px; }
.plc.phone .plc-hl, .plc.phone .plc-hc, .plc.phone .plc-hr { flex: 1 1 auto; width: 100%; flex-wrap: nowrap; }
.plc.phone .plc-hl:empty, .plc.phone .plc-hc:empty, .plc.phone .plc-hr:empty { display: none; }
.plc.phone .plc-hr { justify-content: flex-start; }
.plc.phone .plc-hrow .plc-search { flex: 1 1 auto; width: auto; max-width: none; }
.plc.phone .plc-hrow .plc-tabs { flex: 1 1 auto; overflow-x: auto; }
.plc-hrow .plc-tabs { flex-shrink: 0; max-width: 100%; }
.plc-tabs .plc-tab { flex: none; }
.plc-fbtn ha-icon { --mdc-icon-size: 18px; }
.plc-fbtns { display: inline-flex; gap: 6px; }
.plc-fchip-l { color: var(--secondary-text-color); font-weight: 500; }
.plc-fchip.on .plc-fchip-l { color: inherit; opacity: .8; }
.plc-fcell { min-width: 0; }
/* details header */
.plc-detail-head { position: absolute; left: 14px; right: 14px; bottom: 12px; display: flex; gap: 12px; align-items: flex-end; }
.plc-detail-poster { flex: none; width: 84px; aspect-ratio: 2 / 3; border-radius: 6px; background: #222 center / cover no-repeat; box-shadow: 0 4px 14px rgba(0,0,0,.6); }
.plc-detail-ttl { min-width: 0; }
.plc-detail-head .plc-big { position: static; margin: 0; }
.plc-rates { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.plc-rate, .plc-av { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 5px; font-size: .78em; background: rgba(0,0,0,.55); color: #fff; }
.plc-rate b { color: #f5c518; font-weight: 700; }
.plc-av { border: 1px solid rgba(255,255,255,.5); background: rgba(0,0,0,.35); font-weight: 600; letter-spacing: .03em; }
/* episode picker */
.plc-seasons { display: flex; flex: none; gap: 6px; padding-bottom: 6px; }
.plc-seasons .plc-chip { flex: none; }
.plc-seasons ha-icon { --mdc-icon-size: 15px; }
.plc-seasons small { opacity: .7; }
.plc-ep { display: flex; gap: 10px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--divider-color, #333); }
.plc-ep:last-child { border-bottom: none; }
.plc-ep.next .plc-ep-img { outline: 2px solid var(--plc-a); }
.plc-ep.seen .plc-ep-txt { opacity: .7; }
.plc-ep-img { position: relative; flex: none; width: 112px; aspect-ratio: 16 / 9; border: none; padding: 0; border-radius: 6px; background: #222 center / cover no-repeat; color: #fff; cursor: pointer; overflow: hidden; }
.plc-ep-img > ha-icon { position: absolute; inset: 0; margin: auto; width: 30px; height: 30px; --mdc-icon-size: 22px; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(0,0,0,.5); }
.plc-ep-txt { flex: 1 1 auto; min-width: 0; cursor: pointer; border-radius: 6px; }
.plc-ep-txt:hover .plc-t { color: var(--plc-a); }
.plc-ep.cur { background: color-mix(in srgb, var(--plc-a) 12%, transparent); border-radius: 8px; }
.plc-ep .plc-watched { top: 3px; right: 3px; }
.plc-icon-gap { flex: none; width: 36px; }
.plc.phone .plc-ep-img { width: 96px; }
/* Up next */
.plc-upnext { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 12px; padding: 10px; border-radius: var(--plc-radius, 10px); background: rgba(127,127,127,.12); border-left: 3px solid var(--plc-a); }
.plc-upnext.compact { margin-top: 8px; padding: 6px 8px; width: 100%; box-sizing: border-box; }
.plc-upnext-img { flex: none; width: 96px; aspect-ratio: 16 / 9; border-radius: 6px; background: #222 center / cover no-repeat; }
.plc-upnext-txt { flex: 1 1 140px; min-width: 0; }
.plc-upnext-btns { display: flex; gap: 6px; flex-wrap: wrap; }
.plc-btn.on { border-color: var(--plc-a); color: var(--plc-a); }
/* list view */
.plc-grid.list { grid-template-columns: minmax(0, 1fr) !important; gap: 8px; }
.plc-lrow { position: relative; display: flex; gap: 12px; align-items: stretch; width: 100%; padding: 6px; border: none; border-radius: var(--plc-radius, 10px);
  background: rgba(127,127,127,.08); color: inherit; text-align: left; font: inherit; cursor: pointer; }
.plc-lrow.sel { outline: 2px solid var(--plc-a); }
.plc-lrow-img { position: relative; flex: none; width: 64px; aspect-ratio: 2 / 3; border-radius: 6px; background: #222 center / cover no-repeat; overflow: hidden; }
.plc-lrow-txt { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 3px; padding-right: 48px; }
.plc-lrow-sum { color: var(--secondary-text-color); font-size: .82em; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.plc-lrow .plc-play { top: 50%; bottom: auto; transform: translateY(-50%); }
.plc-lrow .plc-watched { top: 3px; right: 3px; }
/* A–Z jump bar */
.plc-gridwrap.jump { position: relative; padding-right: 26px; }
.plc-jump-slot { position: absolute; top: 0; right: 0; bottom: 0; width: 22px; }
.plc-jump { position: sticky; top: calc(var(--header-height, 0px) + 8px); display: flex; flex-direction: column; align-items: center; max-height: calc(var(--plc-vh, 100vh) - var(--header-height, 56px) - 24px); overflow-y: auto; scrollbar-width: none; }
.plc-jump-l { border: none; background: none; color: var(--secondary-text-color); font: inherit; font-size: 11px; font-weight: 600; line-height: 1; padding: 3px 4px; cursor: pointer; min-height: 18px; }
.plc-jump-l.on, .plc-jump-l:hover { color: var(--plc-a); }
/* recent searches */
.plc-recent { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
.plc-recent-h { color: var(--secondary-text-color); font-size: .8em; text-transform: uppercase; letter-spacing: .06em; }
.plc-recent .plc-chip { padding: 4px 10px; font-size: .85em; }
.plc-recent ha-icon { --mdc-icon-size: 15px; }
.plc-recent-clear { opacity: .7; }
/* compact phone header: one row, tabs scroll, buttons on the right */
.plc.onerow .plc-hrow { display: flex; flex-direction: row; flex-wrap: nowrap; align-items: center; }
.plc.onerow .plc-hl { flex: 1 1 auto; min-width: 0; width: auto; overflow: hidden; }
.plc.onerow .plc-hc { flex: none; width: auto; }
.plc.onerow .plc-hr { flex: none; width: auto; justify-content: flex-end; gap: 6px; }
.plc.onerow .plc-hl .plc-tabs { overflow-x: auto; flex: 1 1 auto; min-width: 0; }
.plc.onerow .plc-title { font-size: min(var(--plc-head-px, 20px), 18px); flex: none; }
.plc-sbar { display: flex; gap: 8px; align-items: center; }
.plc-sbar .plc-search { flex: 1 1 auto; width: auto; max-width: none; }
.plc-tvbtn ha-icon { --mdc-icon-size: 18px; }
.plc-tvbtn-n { max-width: 7em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc.phone .plc-tvbtn-n { display: none; }
.plc-menuchip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-width: 0; }
.plc-menuchip-n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.plc-menuchip ha-icon { --mdc-icon-size: 18px; flex: none; }
.plc-menuchip .chev { opacity: .7; }
.plc-menubtn { position: relative; }
.plc-menubtn .plc-dot { position: absolute; top: 6px; right: 6px; }
.plc-menu { position: absolute; z-index: 12; padding: 6px; border-radius: 14px; background: var(--card-background-color, var(--ha-card-background, #1c1c1c));
  border: 1px solid var(--divider-color, rgba(255,255,255,.12)); box-shadow: 0 12px 32px rgba(0,0,0,.55); max-height: 70vh; overflow-y: auto; box-sizing: border-box;
  animation: plc-menu-in .14s ease-out; }
@keyframes plc-menu-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .plc-menu { animation: none; } }
.plc-menu-h { padding: 6px 10px 4px; color: var(--secondary-text-color); font-size: .72em; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
.plc-menu-i { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 6px 10px; border: none; border-radius: 10px; background: none;
  color: inherit; font: inherit; text-align: left; cursor: pointer; }
.plc-menu-i:hover, .plc-menu-i:focus-visible { background: rgba(127,127,127,.14); outline: none; }
.plc-menu-i.on { background: color-mix(in srgb, var(--plc-a) 16%, transparent); }
.plc-menu-i > ha-icon:first-child { --mdc-icon-size: 22px; color: var(--secondary-text-color); flex: none; }
.plc-menu-i.on > ha-icon:first-child, .plc-menu-i .tick { color: var(--plc-a); }
.plc-menu-t { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.plc-menu-t b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-menu-t small { color: var(--secondary-text-color); font-size: .8em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-menu-i .plc-dot { flex: none; }
.plc.onerow .plc-hl .plc-menuchip { flex: 0 1 auto; min-width: 0; }
.plc.onerow .plc-hl { min-width: 7em; }
/* bigger touch targets on phones */
.plc.phone .plc-chip, .plc.phone .plc-tab, .plc.phone .plc-select, .plc.phone .plc-search, .plc.phone .plc-btn { min-height: max(34px, calc(44px / var(--plc-scale, 1))); }
.plc.phone .plc-chip.icononly { min-width: max(34px, calc(44px / var(--plc-scale, 1))); justify-content: center; }   /* an icon-only chip: round, not a tall pill */
.plc.phone .plc-icon-btn { width: max(34px, calc(44px / var(--plc-scale, 1))); height: max(34px, calc(44px / var(--plc-scale, 1))); }
.plc.phone .plc-np-ctl .plc-icon-btn:not(.big) { width: calc(max(34px, calc(44px / var(--plc-scale, 1))) * var(--np-s, 1));
  height: calc(max(34px, calc(44px / var(--plc-scale, 1))) * var(--np-s, 1)); }
.plc.phone .plc-np-ctl .plc-icon-btn.big { width: calc(max(52px, calc(56px / var(--plc-scale, 1))) * var(--np-s, 1) * var(--np-ps, 1)); height: calc(max(52px, calc(56px / var(--plc-scale, 1))) * var(--np-s, 1) * var(--np-ps, 1)); }
.plc.phone .plc-top .plc-chip, .plc.phone .plc-top .plc-select { padding-top: 0; padding-bottom: 0; }
/* active-filter chips */
.plc-achips { display: flex; gap: 6px; flex-wrap: wrap; }
.plc-achips .plc-chip { padding: 4px 10px; font-size: .8em; }
.plc-achips ha-icon { --mdc-icon-size: 14px; }
.plc-achips .plc-menuchip .chev { opacity: .7; }
/* bottom tab bar */
.plc-footer { margin: 12px calc(-1 * var(--plc-pad, 14px)) calc(-1 * var(--plc-pad, 14px)); padding: 6px var(--plc-pad, 14px) calc(6px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--divider-color, #333); background: var(--card-background-color, var(--ha-card-background, #1c1c1c)); }
.plc-footer.sticky { position: sticky; bottom: 0; z-index: 7; }
.plc-footer .plc-hrow { display: flex; flex-direction: row !important; flex-wrap: nowrap; align-items: center; }
.plc-footer .plc-hl, .plc-footer .plc-hc, .plc-footer .plc-hr { width: auto !important; }
.plc-footer .plc-hc, .plc.onerow .plc-footer .plc-hc { flex: 1 1 auto; justify-content: center; min-width: 0; }   /* the one-row header's flex: none must not shrink the bar */
.plc-footer .plc-tabs { margin: 0; flex: 1 1 auto; justify-content: space-around; }
.plc-footer .plc-tabs .plc-tab { flex: 1 0 auto; }
.plc.bnav .plc-np.mini { margin-bottom: 0; }
.plc.bnavfix .plc-footer.sticky { position: fixed; bottom: 0; left: var(--plc-bnav-l, 0px); width: var(--plc-bnav-w, 100%); margin: 0; box-sizing: border-box; }
.plc.bnavfix, .plc.homelay.bnavfix { padding-bottom: calc(var(--plc-bnav-h, 64px) + 8px) !important; }   /* the page scrolls up from under the bar (the bar may be on the page itself, not in the card) */
.plc-portal > .plc { padding: 0 !important; margin: 0; background: none; height: 0; overflow: visible; }
.plc-portal[hidden] { display: none; }
.plc-portal .plc-footer.sticky { z-index: 3; }   /* under Home Assistant's own menus and dialogs */
.plc-footer .plc-sbar { display: flex; gap: 8px; align-items: center; } .plc-footer .plc-sbar .plc-search { flex: 1 1 auto; min-width: 0; }
.plc-fbtn.plc-icon-btn { position: relative; } .plc-fbtn.plc-icon-btn .plc-fcount { position: absolute; top: -2px; right: -2px; }
/* the page button that expands into the page icons */
.plc-footer .plc-hc:has(.plc-tabxbtn) { min-width: auto; }
.plc-pagedrop { padding: 8px; }
.plc-pagedrop .plc-tabs { flex-direction: column; align-items: stretch; flex-wrap: nowrap; overflow: visible; margin: 0; }
.plc-pagedrop .plc-tabs .plc-tab { justify-content: flex-start; width: 100%; }
.plc-footer .plc-tabs.plc-pagesingle { flex: 0 0 auto; } .plc-tabs.plc-pagesingle .plc-tab { flex: 0 0 auto; }
.plc-tabx { display: flex; flex: 1 1 auto; align-items: center; justify-content: space-around; gap: 6px; transform-origin: center; animation: plc-tabx-in .18s ease-out; }
.plc-tabx-i.on { color: var(--plc-a); border-color: var(--plc-a); box-shadow: 0 0 0 1px var(--plc-a) inset; }
@keyframes plc-tabx-in { from { transform: scaleX(.25); opacity: 0; } to { transform: none; opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .plc-tabx { animation: none; } }
.plc.tabx .plc-hrow:has(.plc-tabx) > div:not(:has(.plc-tabx)) { display: none; }
.plc.tabx .plc-hrow:has(.plc-tabx) > div:has(.plc-tabx) { flex: 1 1 auto; width: 100% !important; justify-content: center; }
.plc.tabx .plc-hrow:has(.plc-tabx) > div > :not(.plc-tabx) { display: none; }
/* header that hides while scrolling down */
.plc.stickyhdr { overflow: visible; }
.plc.stickyhdr .plc-top { position: sticky; top: var(--header-height, 0px); z-index: 6; background: var(--card-background-color, var(--ha-card-background, #1c1c1c));
  transition: transform .25s ease, opacity .25s ease; padding-top: 4px; }
.plc.stickyhdr.hdr-hidden .plc-top { transform: translateY(-110%); opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .plc.stickyhdr .plc-top { transition: none; } }
.plc-fcount { display: inline-flex; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: color-mix(in srgb, var(--primary-text-color) 16%, transparent);
  color: var(--primary-text-color); font-size: .75em; font-weight: 700; align-items: center; justify-content: center; }
.plc-fpanel-h { display: flex; align-items: center; gap: 8px; }
.plc-sheet.fit { align-items: center; }
.plc-sheet.fit .plc-sheet-in { width: auto; max-width: min(520px, calc(100% - 24px)); border-radius: 16px; }
.plc-sheet.fit .plc-fpanel-h { gap: 6px; }
.plc-sheet.fit .plc-fpanel-h .plc-big { margin: 0 12px 0 0; }
.plc-sheet.fit .plc-btn { flex: none; padding: 6px 14px; min-height: 0; }
.plc-fgrid { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px 12px; align-items: center; margin-top: 8px; }
.plc-fgrid > label { color: var(--secondary-text-color); font-size: .9em; }
.plc-fgrid .plc-select { width: 100%; }
.plc-fgrid .plc-chips { margin: 0; }
.plc-hrow + .plc-hrow { margin-top: 8px; }
.plc-hl, .plc-hc, .plc-hr { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; }
.plc-hl { justify-content: flex-start; }
.plc-hc { justify-content: center; }
.plc-hr { justify-content: flex-end; }
.plc-hrow .plc-tabs { margin: 0; min-width: 0; }
.plc-hrow .plc-search { flex: 0 1 var(--plc-search-w, 280px); width: var(--plc-search-w, 280px); max-width: 100%; min-width: 100px; }
.plc-phead { padding: 2px 2px 0; }
.plc-chip.icononly { padding: 6px 9px; }
.plc-bar1 { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.plc-bar1 .plc-tabs { margin: 0; flex: 0 1 auto; min-width: 0; }
.plc-bar2 { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
.plc-tools { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; justify-content: flex-end; flex: 1 1 auto; min-width: 0; }
.plc-tools .plc-search { flex: 1 1 160px; max-width: 280px; }
.plc-chip ha-icon { --mdc-icon-size: 18px; }
.plc-ring { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); z-index: 2; width: 96px; height: 96px; padding: 0; border: 0; border-radius: 50%;
  background: rgba(0,0,0,.45); cursor: pointer; display: grid; place-items: center; -webkit-tap-highlight-color: transparent; }
.plc-ring svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
.plc-ring circle { fill: none; stroke-width: 4; }
.plc-ring .bg { stroke: rgba(255,255,255,.25); }
.plc-ring .fg { stroke: var(--plc-a); stroke-linecap: round; transition: stroke-dashoffset .1s linear; }
.plc-ring-t { position: relative; display: flex; flex-direction: column; align-items: center; line-height: 1; color: #fff; text-shadow: 0 1px 6px rgba(0,0,0,.8); }
.plc-ring-n { font-size: 2.2em; font-weight: 800; }
.plc-ring-c { font-size: .72em; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; margin-top: 3px; opacity: .9; }
.plc-cast { color: var(--secondary-text-color); font-size: .85em; }
.plc-npfull { position: fixed; inset: 0; z-index: 10; overflow-y: auto; padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  background: var(--card-background-color, var(--ha-card-background, #111)); display: flex; flex-direction: column; gap: 12px; }
.plc-npfull-h { display: flex; align-items: center; }
.plc-npfull .plc-side-card { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; }
.plc-npfull .plc-side-art { flex: 1 1 auto; min-height: 160px; aspect-ratio: auto; background-size: contain; background-color: #000; }
.plc-npfull .plc-side-info .plc-big { font-size: 1.4em; }
.plc-vol { display: inline-flex; align-items: center; gap: 6px; }
/* the rocker: one pill, − | level | + */
.plc-vrock { position: relative; gap: 0; height: calc(40px * var(--np-s, 1)); border-radius: 999px; border: 1px solid var(--divider-color, #555); overflow: hidden; }
.plc-vrock button { position: relative; z-index: 1; height: 100%; border: none; background: none; color: inherit; display: grid; place-items: center; padding: 0; }
.plc-vr-b { width: calc(42px * var(--np-s, 1)); } .plc-vr-b ha-icon { --mdc-icon-size: calc(20px * var(--np-s, 1)); }
.plc-vr-n { min-width: calc(54px * var(--np-s, 1)); border-left: 1px solid var(--divider-color, #444) !important; border-right: 1px solid var(--divider-color, #444) !important;
  grid-auto-flow: row; align-content: center; gap: 1px; line-height: 1; }
.plc-vr-n .plc-vol-n { min-width: 0; font-size: calc(17px * var(--np-s, 1)); font-weight: 800; opacity: 1; color: var(--plc-a); }
.plc-vr-n small { font-size: calc(8.5px * var(--np-s, 1)); font-weight: 700; letter-spacing: .14em; text-transform: uppercase; opacity: .65; }
.plc-vrock.muted { border-color: color-mix(in srgb, var(--error-color, #e55) 60%, transparent); }
.plc-vrock.muted .plc-vol-n, .plc-vrock.muted small { color: var(--error-color, #e55); }
.plc-vrock.fill .plc-vr-n { border: none !important; }
.plc-vfill { position: absolute; left: 0; top: 0; bottom: 0; width: var(--v, 0%); background: linear-gradient(90deg, color-mix(in srgb, var(--plc-a) 40%, transparent), color-mix(in srgb, var(--plc-a) 18%, transparent)); transition: width .2s; }
.plc-vrock.fill .plc-vr-n { min-width: calc(90px * var(--np-s, 1)); }
.plc-vrock.drag { cursor: ew-resize; touch-action: none; }
.plc-vol-n { font-size: .8em; min-width: 2.2em; text-align: center; font-variant-numeric: tabular-nums; opacity: .8; }
.plc-power.on { color: var(--success-color, #4caf50); }
.plc-side-art { position: relative; }
.plc-side-ph { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--secondary-text-color); }
.plc-side-ph ha-icon { --mdc-icon-size: 56px; opacity: .6; }
.plc-side-ph span { font-weight: 600; }
.plc-np-status { display: inline-flex; align-items: center; gap: 8px; margin-top: 14px; padding: 10px 18px; border-radius: 999px; font-size: 1.1em; font-weight: 700;
  color: #fff; background: color-mix(in srgb, #22c55e 30%, rgba(0,0,0,.6)); border: 1px solid color-mix(in srgb, #22c55e 70%, transparent); }
.plc-np-status.paused { background: color-mix(in srgb, #f59e0b 25%, rgba(0,0,0,.6)); border-color: color-mix(in srgb, #f59e0b 70%, transparent); }
.plc-side-ph .plc-np-status ha-icon { --mdc-icon-size: 24px; opacity: 1; color: #22c55e; }
.plc-side-ph .plc-np-status.paused ha-icon { color: #f59e0b; }
.plc-side-ph .plc-applogo { width: 46%; height: auto; max-height: 50%; object-fit: contain; }
.plc-appword { font-size: 1.6em; font-weight: 800; letter-spacing: -.01em; text-align: center; padding: 0 8px; line-height: 1.1; }
.plc-sess-logo { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 9px; text-align: center; }
.plc-sess-logo .plc-applogo { width: 70%; height: auto; max-height: 45%; object-fit: contain; }
.plc-sess-logo span { display: none; } .plc-sess-logo .plc-appword { display: block; font-size: 11px; }
.plc-side-img { position: absolute; inset: 0; background: center 15% / cover no-repeat; }   /* cropped from the bottom: heads stay in view */
.plc-np-x, .plc-np-move, .plc-np-power { position: absolute; z-index: 2; }
.plc-np-x { top: 8px; right: 8px; }
.plc-np-move { top: 8px; left: 8px; max-width: calc(100% - 70px); font-size: .8em; }
.plc-detail-tl { position: absolute; z-index: 2; top: 10px; left: 10px; max-width: calc(100% - 80px); font-size: .82em; background: rgba(0,0,0,.55); color: #fff; border-color: rgba(255,255,255,.25); }
.plc .plc-btn.plc-moreeps { border: 2px solid var(--plc-a); color: var(--plc-a); font-weight: 700; background: none; }
.plc .plc-btn.plc-moreeps.on { background: color-mix(in srgb, var(--plc-a) 16%, transparent); }
.plc-np-move span, .plc-np-move { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-np-power { right: 8px; bottom: 8px; }
.plc-np-remote { position: absolute; z-index: 2; left: 8px; bottom: 8px; background: rgba(0,0,0,.55); }
/* Showtime Remote: full screen, dark, made for a dark room */
.plc-remote { --rm-a: var(--plc-rm-a, #c9a35a); --rm-p: var(--plc-rm-p, #12161a); --rm-line: rgba(255,255,255,.07);
  position: fixed; inset: 0; z-index: 20; display: flex; flex-direction: column; gap: 14px; overflow: hidden;
  padding: max(18px, env(safe-area-inset-top, 0px)) 26px calc(18px + env(safe-area-inset-bottom, 0px)); background: var(--plc-rm-bg, #0b0d10); color: var(--rm-a);
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.plc-remote.condensed .plc-rm-title, .plc-remote.condensed .plc-rm-ends b, .plc-remote.condensed .lbl {
  font-family: "Bebas Neue", "Oswald", "Roboto Condensed", sans-serif-condensed, "Bahnschrift Condensed", "Arial Narrow", sans-serif; font-stretch: condensed; letter-spacing: .02em; }
.plc-rm-head { display: flex; align-items: flex-end; gap: 16px; }
.plc-rm-demobtn { flex: none; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 999px;
  border: 1px solid var(--rm-line); background: none; color: var(--rm-a); font: inherit; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; font-size: 12px; cursor: pointer; }
.plc-rm-pwr.busy { opacity: .7; } .plc-rm-demobtn.plc-rm-pwr.on { color: var(--success-color, #43a047); border-color: currentColor; }
.plc-rm-demobtn.on { border-color: var(--rm-a); background: color-mix(in srgb, var(--rm-a) 18%, transparent); }
.plc-remote.demos { padding-right: calc(min(440px, 44vw) + 40px); }
.plc-rm-demoslot { position: absolute; top: 0; right: 0; bottom: 0; width: min(440px, 44vw); z-index: 3; background: var(--rm-p); border-left: 1px solid var(--rm-line);
  padding: max(18px, env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)); box-sizing: border-box; display: flex; }
@media (max-width: 700px) { .plc-remote.demos { padding-right: 26px; } .plc-rm-demoslot { width: 100%; top: 34%; border-left: none; border-top: 1px solid var(--rm-line); border-radius: 18px 18px 0 0; } }
.plc-dm { flex: 1 1 0; min-width: 0; max-width: 100%; min-height: 0; display: flex; flex-direction: column; gap: 10px; color: var(--rm-a); }
.plc-dm-head { display: flex; align-items: center; gap: 6px; min-width: 0; } .plc-dm-head > * { flex: none; } .plc-dm-head .sp { flex: 1; } .plc-dm-head h3 { margin: 0; font-size: 18px; letter-spacing: .12em; text-transform: uppercase; }
.plc-dm .sp { flex: 1; }
.plc-dm-tb { display: inline-flex; align-items: center; gap: 4px; min-width: 34px; height: 34px; padding: 0 8px; justify-content: center; border-radius: 999px; border: 1px solid var(--rm-line); background: none; color: inherit; font: inherit; cursor: pointer; }
.plc-dm-tb.bad { color: var(--error-color, #db4437); } .plc-dm-tb:disabled { opacity: .3; }
.plc-dm-seqs, .plc-dm-chips, .plc-dm-start { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.plc-dm-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--rm-line); background: none; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
.plc-dm-chip span { opacity: .6; font-size: .9em; } .plc-dm-chip.on { border-color: var(--rm-a); background: color-mix(in srgb, var(--rm-a) 18%, transparent); font-weight: 700; }
.plc .plc-dm-go { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 999px; border: none; background: var(--rm-a); color: var(--rm-p); font: inherit; font-weight: 700; cursor: pointer; }
.plc .plc-dm-go:disabled { opacity: .35; }
.plc-dm-now { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; background: color-mix(in srgb, var(--rm-a) 14%, transparent); }
.plc-dm-nowt { flex: 1; min-width: 0; display: flex; flex-direction: column; } .plc-dm-nowt small { opacity: .75; } .plc-dm-nowt b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; }
.plc-dm-ctl { display: flex; gap: 6px; } .plc-dm-ctl button { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--rm-line); background: none; color: inherit; display: grid; place-items: center; cursor: pointer; }
.plc-dm-list { flex: 1 1 auto; min-height: 0; min-width: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; scrollbar-width: thin; }
.plc-dm-row { display: flex; align-items: center; gap: 6px; min-width: 0; } .plc-dm-row.on .plc-dm-play { border-color: var(--rm-a); background: color-mix(in srgb, var(--rm-a) 14%, transparent); }
.plc-dm-list.pick .plc-dm-row { padding: 4px 6px; border-radius: 12px; border: 1px solid var(--rm-line); cursor: pointer; }
.plc-dm-play { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 6px 10px 6px 6px; border-radius: 12px; border: 1px solid var(--rm-line); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.plc-dm .n { width: 22px; text-align: center; opacity: .6; font-size: 12px; flex: none; }
.plc-dm .th { width: 72px; height: 40px; flex: none; border-radius: 6px; background: center / cover no-repeat rgba(255,255,255,.06); }
.plc-dm .t { flex: 1; min-width: 0; display: flex; flex-direction: column; } .plc-dm .t b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; } .plc-dm .t small { opacity: .6; }
.plc-dm-chip ha-icon { --mdc-icon-size: 16px; }
.plc-dm .plc-dm-sel { flex: 1 1 100%; min-width: 0; height: 42px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--rm-line); background: rgba(255,255,255,.04); color: inherit; font: inherit; font-size: 15px; font-weight: 600; }
.plc-dm .plc-dm-sel option { background: var(--rm-p, #12161a); color: var(--rm-a); }
.plc-dm-desc { margin: 0; font-size: 13px; line-height: 1.4; opacity: .8; white-space: pre-line; }
.plc-dm-sum { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; opacity: .9; } .plc-dm-sum .out { color: var(--warning-color, #e0a030); } .plc-dm-sum .plc-dm-tb { height: 28px; margin-left: auto; font-size: 12px; }
.plc-dm-sess { opacity: .75; font-size: 12px; margin-top: 2px; }
.plc-dm .t small em { font-style: normal; font-weight: 600; opacity: 1; }
.plc-dm-row.on .t small em { color: var(--rm-a); }
.plc-dm-row.done .plc-dm-play { opacity: .55; } .plc-dm-row.done .n ha-icon { --mdc-icon-size: 16px; color: var(--success-color, #43a047); }
.plc-dm-row.out .plc-dm-play { opacity: .4; } .plc-dm-row.out .t b { text-decoration: line-through; }
.plc-dm-x { flex: none; width: 34px; height: 34px; border-radius: 50%; border: none; background: none; color: inherit; display: grid; place-items: center; cursor: pointer; }
.plc-dm-list .t b { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.25; overflow-wrap: anywhere; }
.plc-dm-mv { flex: none; display: flex; flex-direction: column; gap: 2px; }
.plc-dm-mv button { width: 32px; height: 19px; border-radius: 8px; border: 1px solid var(--rm-line); background: none; color: inherit; display: grid; place-items: center; cursor: pointer; padding: 0; }
.plc-dm-mv button:disabled { opacity: .25; cursor: default; } .plc-dm-mv ha-icon { --mdc-icon-size: 18px; }
.plc-dm-skip { flex: none; width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--rm-line); background: none; color: inherit; display: grid; place-items: center; cursor: pointer; opacity: .75; }
.plc-dm-skip.out { opacity: 1; color: var(--warning-color, #e0a030); border-color: currentColor; }
.plc-dm-msg { opacity: .7; padding: 8px 2px; } .plc-dm-msg.bad { color: var(--error-color, #db4437); opacity: 1; }
.plc-dm-form { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
.plc-dm-g { margin-top: 8px; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; opacity: .75; } .plc-dm-h { margin: 0; font-size: 12px; opacity: .65; }
.plc-dm-f { display: flex; align-items: center; gap: 8px; } .plc-dm-f > span { flex: 0 0 44%; font-size: 13px; } .plc-dm-f em { font-style: normal; opacity: .6; }
.plc-dm-f input, .plc-dm-f select, .plc-dm select { flex: 1; min-width: 0; padding: 7px 10px; border-radius: 10px; border: 1px solid var(--rm-line); background: rgba(255,255,255,.04); color: inherit; font: inherit; }
.plc-dm-f input[type=number] { flex: 0 0 6em; } .plc-dm-c { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.plc-rm-ttl { flex: 1; min-width: 0; }
.plc-rm-eyebrow { font-size: max(12px, calc(var(--rm-sub, 13px) * .95)); font-weight: 700; letter-spacing: .2em; text-transform: uppercase; opacity: .75; }
.plc-rm-title { font-size: min(var(--rm-ttl, 60px), 9vw); font-weight: 800; line-height: 1; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 4px; }
.plc-rm-sub { font-size: 14px; opacity: .7; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plc-rm-ends { display: flex; flex-direction: column; align-items: flex-end; flex: none; }
.plc-rm-ends span { font-size: 12px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; opacity: .75; }
.plc-rm-ends b { font-size: min(calc(var(--rm-ttl, 60px) * .8), 8vw); font-weight: 800; letter-spacing: .06em; font-variant-numeric: tabular-nums; }
.plc-rm-x { flex: none; align-self: flex-start; width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--rm-line); background: none; color: var(--rm-a); display: grid; place-items: center; }
.plc-rm-x.small { width: 30px; height: 30px; border: none; }
.plc-rm-bar { height: 4px; border-radius: 2px; background: var(--rm-line); overflow: hidden; flex: none; }
.plc-rm-bar i { display: block; height: 100%; width: 0; background: var(--rm-a); transition: width 1s linear; }
.plc-rm-grid { flex: 1 1 auto; min-height: 0; display: grid; gap: 14px; grid-template-columns: minmax(84px, 1fr) minmax(0, 5fr) minmax(84px, 1fr); grid-template-rows: minmax(0, 1fr) minmax(76px, auto); }
.plc-rm-left { display: grid; gap: 14px; grid-template-rows: 2fr 1fr 2fr; min-height: 0; }
.plc-rm-right { display: flex; flex-direction: column; gap: 14px; min-height: 0; }
.plc-rm-right > * { flex: 1 1 0; }
.plc-rm-right .plc-rm-btn .top { flex-direction: column; gap: 8px; } .plc-rm-right .plc-rm-btn .lbl { font-size: min(calc(var(--rm-lbl, 26px) * .65), 4vw); letter-spacing: .12em; }
.plc-rm-bottom { grid-column: 1 / -1; display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); }
.plc-rm-bottom:empty { display: none; }
.plc-rm-bottom .wide { grid-column: span 1; }
.plc-rm-center { display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 18px; padding: 18px clamp(18px, 5%, 60px); border-radius: 20px; background: var(--rm-p); border: 1px solid var(--rm-line); min-height: 0; }
.plc-rm-ctl { display: flex; align-items: center; justify-content: center; gap: clamp(24px, 8%, 110px); }
.plc-rm-ctl.both { gap: clamp(12px, 4%, 64px); }
.plc-rm-seek { display: flex; align-items: center; gap: 14px; font-size: var(--rm-sub, 15px); font-variant-numeric: tabular-nums; opacity: .9; }
.plc-rm-track { position: relative; flex: 1; height: 8px; border-radius: 4px; background: rgba(255,255,255,.12); cursor: pointer; touch-action: none; }
.plc-rm-track::before { content: ''; position: absolute; inset: -14px 0; }   /* a bigger touch target */
.plc-rm-track i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; border-radius: inherit; background: var(--rm-a); }
.plc-rm-track b { position: absolute; top: 50%; left: 0; width: 22px; height: 22px; border-radius: 50%; background: var(--rm-a); transform: translate(-50%, -50%); box-shadow: 0 0 0 4px rgba(0,0,0,.5); }
/* the lighting buttons on the remote itself: a wider right column, two across when there are many */
.plc-rm-grid:has(.plc-rm-right.lights) { grid-template-columns: minmax(84px, 1fr) minmax(0, 4fr) minmax(150px, 1.6fr); }
.plc-rm-grid:has(.plc-rm-right.lights.two) { grid-template-columns: minmax(84px, 1fr) minmax(0, 3.6fr) minmax(240px, 2.2fr); }
.plc-rm-right.lights { display: grid; grid-auto-rows: minmax(0, 1fr); gap: 10px; overflow-y: auto; }
.plc-rm-right.lights.two { grid-template-columns: 1fr 1fr; }
.plc-rm-right.lights .plc-rm-btn { min-height: 52px; }
.plc-rm-btn { position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 56px;
  padding: 8px; border-radius: 16px; border: 1px solid var(--rm-line); background: var(--rm-p); color: var(--rm-a); font: inherit; cursor: pointer; }
.plc-rm-btn .top { display: inline-flex; align-items: center; gap: 10px; }
.plc-rm-btn ha-icon { --mdc-icon-size: var(--rm-ic, 32px); }
.plc-rm-btn .lbl { font-size: min(var(--rm-lbl, 26px), 5vw); font-weight: 800; text-transform: uppercase; letter-spacing: .03em; }
.plc-rm-bottom .plc-rm-btn { container-type: inline-size; }   /* labels sized by the button (the Demos pane narrows them) */
.plc-remote .plc-rm-bottom .plc-rm-btn .lbl { font-size: min(var(--rm-lbl, 26px), 5vw, 8.5cqi); }
.plc-rm-bottom .plc-rm-btn .top { max-width: 100%; min-width: 0; }
.plc-rm-bottom .plc-rm-btn .lbl { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-rm-btn .sub { font-size: min(var(--rm-sub, 13px), 3.4vw); font-weight: 700; letter-spacing: .16em; text-transform: uppercase; opacity: .7; text-align: center; }
.plc-rm-btn.mute .top { flex-direction: column; gap: 4px; } .plc-rm-btn.mute .lbl { font-size: min(var(--rm-sub, 13px), 3.4vw); letter-spacing: .16em; }
.plc-rm-btn.dark { background: #000; }
.plc-rm-btn.lit { background: color-mix(in srgb, var(--rm-a) 22%, var(--rm-p)); border-color: color-mix(in srgb, var(--rm-a) 60%, transparent); }
.plc-rm-btn:active, .plc-rm-skip:active, .plc-rm-play:active { filter: brightness(1.3); }
.plc-rm-play { width: clamp(110px, 15vw, 180px); aspect-ratio: 1; border-radius: 50%; background: #000; border: 1.5px solid var(--rm-a); color: var(--rm-a); display: grid; place-items: center;
  position: relative; overflow: hidden; cursor: pointer; }
.plc-rm-play { container-type: inline-size; }
.plc-rm-play ha-icon { --mdc-icon-size: 52cqi; }   /* a share of the circle (it shrinks on small screens): never cut off */
.plc-rm-center, .plc-rm-left, .plc-rm-right, .plc-rm-bottom { min-width: 0; }
.plc-rm-skip { display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: none; color: var(--rm-a); font: inherit; font-size: var(--rm-sub, 13px); letter-spacing: .1em;
  position: relative; overflow: hidden; padding: 14px; border-radius: 16px; cursor: pointer; }
.plc-rm-skip ha-icon { --mdc-icon-size: calc(var(--rm-ic, 32px) * 1.5); }
.plc-remote .plc-hold::after { background: color-mix(in srgb, var(--rm-a) 35%, transparent); }
.plc-rm-popslot { position: absolute; right: 26px; bottom: calc(110px + env(safe-area-inset-bottom, 0px)); z-index: 3; width: min(480px, calc(100vw - 52px)); }
.plc-remote button, .plc-remote [data-rmhold] { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: manipulation; }
.plc-rm-tools { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px; }
.plc-rm-tools:not(:has(button)) { display: none; }
.plc-rm-tool { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--rm-line); background: #000;
  color: var(--rm-a); font: inherit; font-size: min(var(--rm-sub, 13px), 3.2vw); font-weight: 700; letter-spacing: .12em; text-transform: uppercase; cursor: pointer; position: relative; overflow: hidden; }
.plc-rm-tool ha-icon { --mdc-icon-size: 18px; }
.plc-rm-tool.on { border-color: var(--rm-a); }
.plc-rm-tool.accent { background: var(--rm-a); color: #000; border-color: var(--rm-a); }
.plc-rm-nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.plc-rm-nav .plc-rm-btn { min-height: 64px; }
.plc-rm-nav .plc-rm-btn.ok { border-color: var(--rm-a); }
.plc-rm-next { display: grid; grid-template-columns: minmax(120px, 42%) 1fr; gap: 12px; align-items: start; }
.plc-rm-next-img { aspect-ratio: 16 / 9; border-radius: 10px; background: #111 center / cover no-repeat; }
.plc-rm-next-se { font-size: 12px; font-weight: 700; letter-spacing: .16em; opacity: .75; }
.plc-rm-next-t { font-size: 18px; font-weight: 800; margin: 2px 0 4px; }
.plc-rm-next-sum { font-size: 13px; line-height: 1.35; opacity: .8; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; color: #ddd; }
.plc-rm-next-play { width: 100%; margin: 12px 0; min-height: 56px; }
.plc-rm-next-list { display: flex; flex-direction: column; gap: 6px; max-height: 40vh; overflow-y: auto; }
.plc-rm-next-row { display: flex; align-items: center; gap: 10px; padding: 6px; border-radius: 10px; border: 1px solid var(--rm-line); background: none; color: var(--rm-a); font: inherit; text-align: left; cursor: pointer; }
.plc-rm-next-row.on { border-color: var(--rm-a); background: color-mix(in srgb, var(--rm-a) 14%, transparent); }
.plc-rm-next-row .i { flex: none; width: 72px; aspect-ratio: 16 / 9; border-radius: 6px; background: #111 center / cover no-repeat; }
.plc-rm-next-row .t { flex: 1; min-width: 0; font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plc-rm-warn { position: absolute; top: 8px; right: 8px; width: 10px; height: 10px; border-radius: 50%; background: #ffb300; box-shadow: 0 0 0 2px #000; }
.plc-rm-btn.dead { opacity: .4; }
.plc-rm-addl { max-height: calc(100% - 24px); overflow-y: auto; }
.plc-rm-lights { display: flex; flex-direction: column; gap: 14px; margin-top: 14px; }
.plc-rm-lrow { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.plc-rm-range { display: grid; grid-template-columns: 11em 1fr; align-items: center; gap: 14px; font-size: min(var(--rm-sub, 13px), 3.4vw); font-weight: 700;
  letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.8); }
.plc-rm-range input { width: 100%; height: 32px; margin: 0; accent-color: var(--rm-a); }
.plc-rm-range.ct input, .plc-rm-range.hue input { -webkit-appearance: none; appearance: none; height: 16px; border-radius: 8px; }
.plc-rm-range.ct input { background: linear-gradient(90deg, #ff9a3c, #fff3e0, #cfe3ff); }
.plc-rm-range.hue input { background: linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
.plc-rm-range.ct input::-webkit-slider-thumb, .plc-rm-range.hue input::-webkit-slider-thumb { -webkit-appearance: none; width: 30px; height: 30px; border-radius: 50%; background: #fff; border: 3px solid #000; }
.plc-rm-range.ct input::-moz-range-thumb, .plc-rm-range.hue input::-moz-range-thumb { width: 26px; height: 26px; border-radius: 50%; background: #fff; border: 3px solid #000; }
.plc-rm-lnames { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: rgba(255,255,255,.6); }
.plc-rm-lnames .on { color: var(--rm-a); } .plc-rm-lnames .dead { opacity: .5; text-decoration: line-through; }
.plc-rm-pop { background: #000; border: 1px solid rgba(255,255,255,.1); border-radius: 18px; padding: 14px 16px 16px; box-shadow: 0 20px 60px rgba(0,0,0,.7); }
.plc-rm-pophead { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; opacity: .85; margin-bottom: 12px; }
.plc-rm-popgrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.plc-rm-popgrid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.plc-rm-popgrid .plc-rm-btn { min-height: 72px; }
.plc-rm-empty { grid-column: 1 / -1; margin: 0; opacity: .7; font-size: 14px; }
.plc-rm-black { position: absolute; inset: 0; z-index: 10; background: #000; display: none; place-items: center; cursor: pointer; }
.plc-remote.black .plc-rm-black { display: grid; }
.plc-rm-clock { color: var(--rm-a); opacity: .28; font-size: clamp(22px, 4vw, 40px); font-weight: 700; letter-spacing: .06em; transition: transform 2s ease; }
/* phones on their side: little height, so a compact remote (smaller title, rows that fit, buttons in a row) */
@media (orientation: landscape) and (max-height: 520px) {
  .plc-remote { padding: max(8px, env(safe-area-inset-top, 0px)) 16px calc(8px + env(safe-area-inset-bottom, 0px)); gap: 6px; }
  .plc-rm-eyebrow { font-size: 10px; }
  .plc-rm-title { font-size: min(var(--rm-ttl, 60px), 7vw, 10vh); }
  .plc-rm-sub { font-size: 12px; margin-top: 2px; }
  .plc-rm-ends span { font-size: 10px; }
  .plc-rm-ends b { font-size: min(calc(var(--rm-ttl, 60px) * .8), 6vw, 9vh); }
  .plc-rm-x { width: 34px; height: 34px; }
  .plc-rm-grid { gap: 8px; grid-template-rows: minmax(0, 1fr) minmax(48px, auto); }
  .plc-rm-left { gap: 8px; grid-template-rows: repeat(3, minmax(0, 1fr)); }
  .plc-rm-left .plc-rm-btn { min-height: 0; } .plc-rm-btn.mute .lbl { display: none; }
  .plc-rm-center { padding: 6px 14px; gap: 6px; }
  .plc-rm-ctl, .plc-rm-ctl.both { gap: clamp(10px, 3vw, 48px); }
  .plc-rm-play { width: clamp(60px, 24vh, 150px); flex: none; }
  .plc-rm-skip { gap: 2px; font-size: 11px; } .plc-rm-skip ha-icon { --mdc-icon-size: min(calc(var(--rm-ic, 32px) * 1.5), 11vh); }
  .plc-rm-seek { font-size: 12px; gap: 10px; }
  .plc-rm-tools { gap: 6px; } .plc-rm-tool { height: 28px; padding: 0 10px; font-size: 10px; } .plc-rm-tool ha-icon { --mdc-icon-size: 15px; }
  .plc-rm-nav { gap: 6px; } .plc-rm-nav .plc-rm-btn { min-height: 0; height: min(64px, calc((100vh - 150px) / 3)); }
  .plc-rm-nav .plc-rm-btn ha-icon { --mdc-icon-size: 22px; } .plc-rm-nav .plc-rm-btn .lbl { font-size: 14px; }
  .plc-remote .plc-rm-bottom .plc-rm-btn .lbl { font-size: min(var(--rm-lbl, 26px), 2.6vw, 7cqi); }
  .plc-rm-next { grid-template-columns: 34% 1fr; } .plc-rm-next-list { max-height: 30vh; }
  .plc-rm-right.lights { gap: 6px; grid-auto-rows: minmax(36px, 1fr); }
  .plc-rm-right.lights .plc-rm-btn { min-height: 36px; flex-direction: row; gap: 6px; padding: 4px 8px; }
  .plc-rm-right.lights .plc-rm-btn .top { flex-direction: row; } .plc-rm-right.lights .plc-rm-btn ha-icon { --mdc-icon-size: 20px; }
  .plc-rm-right.lights .plc-rm-btn .sub { font-size: 10.5px; letter-spacing: .08em; }
  .plc-rm-bottom { gap: 8px; } .plc-rm-bottom .plc-rm-btn { min-height: 48px; flex-direction: row; gap: 10px; padding: 4px 10px; }
  .plc-rm-bottom .plc-rm-btn ha-icon { --mdc-icon-size: 24px; } .plc-rm-bottom .plc-rm-btn .sub { font-size: 10px; }
  .plc-rm-popslot { bottom: 64px; max-height: calc(100vh - 80px); overflow-y: auto; }
}
/* phones and tablets held upright: stacked */
@media (orientation: portrait) {
  .plc-remote { padding-left: 16px; padding-right: 16px; gap: 12px; }
  .plc-rm-grid { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(200px, 1fr) auto auto; gap: 12px; }
  .plc-rm-center { padding: 14px 10px; gap: 14px; }
  .plc-rm-ctl, .plc-rm-ctl.both { gap: clamp(6px, 3vw, 28px); }
  .plc-rm-play { width: clamp(80px, 26vw, 160px); flex: none; }
  .plc-rm-skip ha-icon { --mdc-icon-size: min(calc(var(--rm-ic, 32px) * 1.5), 11vw); }
  .plc-rm-skip { font-size: min(var(--rm-sub, 13px), 3.4vw); }
  .plc-rm-left { grid-row: 3; grid-template-rows: none; grid-template-columns: 1fr 1fr 1fr; }
  .plc-rm-center { grid-row: 2; }
  .plc-rm-right { grid-row: 1; flex-direction: row; } .plc-rm-right > * { min-height: 64px; }
  .plc-rm-grid:has(.plc-rm-right.lights), .plc-rm-grid:has(.plc-rm-right.lights.two) { grid-template-columns: minmax(0, 1fr); }
  .plc-rm-right.lights, .plc-rm-right.lights.two { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 48px; max-height: calc(3 * 48px + 20px); }
  .plc-rm-right.lights:empty { display: none; }
  .plc-rm-right.lights .plc-rm-btn { min-height: 48px; flex-direction: row; gap: 6px; padding: 6px; }
  .plc-rm-right.lights .plc-rm-btn ha-icon { --mdc-icon-size: 22px; }
  .plc-rm-right.lights .plc-rm-btn .sub { font-size: 11px; letter-spacing: .08em; }
  .plc-rm-head { flex-wrap: wrap; row-gap: 4px; }
  .plc-rm-ttl { flex: 1 1 100%; order: 0; }
  .plc-rm-ends { order: 1; flex: 1; flex-direction: row; align-items: baseline; gap: 10px; }
  .plc-rm-ends b { font-size: min(calc(var(--rm-ttl, 60px) * .55), 8vw); }
  .plc-rm-x { order: 2; position: absolute; top: max(14px, env(safe-area-inset-top, 0px)); right: 14px; }
  .plc-rm-ttl { padding-right: 48px; }
  .plc-rm-bottom { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
  .plc-rm-bottom .plc-rm-btn { padding: 8px 4px; min-height: 64px; }
  .plc-rm-left { gap: 10px; } .plc-rm-left .plc-rm-btn { min-height: 56px; }
  .plc-rm-bottom .plc-rm-btn .top { flex-direction: column; gap: 4px; }
  .plc-rm-bottom .plc-rm-btn .lbl { font-size: min(var(--rm-lbl, 30px), 4.2vw); }
  .plc-remote .plc-rm-bottom .plc-rm-btn .lbl { font-size: min(var(--rm-lbl, 30px), 4.2vw, 11cqi); }
  .plc-rm-bottom .plc-rm-btn .sub { font-size: min(var(--rm-sub, 15px), 2.8vw); letter-spacing: .06em; }
  .plc-rm-bottom { grid-row: 4; grid-template-columns: 1fr 1fr; }
  .plc-rm-popslot { left: 16px; right: 16px; width: auto; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); }
  .plc-rm-popgrid.three { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.plc-side-art .plc-icon-btn, .plc-side-art .plc-chip { background: rgba(0,0,0,.55); border-color: rgba(255,255,255,.35); color: #fff; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
`;

// ------------------------------------------------------------------------------------------- data
// Module-level, so a card element the Dashboard editor recreates renders the same view at once.

const CACHE = new Map();    // request key → { data, ts }
const VIEW = new Map();     // card key → view state
const ws = (hass, type, extra = {}) => hass.callWS({ type: `plex_center/${type}`, ...extra });

async function cached(hass, key, ttl, fetch, { force = false } = {}) {
  const hit = CACHE.get(key);
  if (hit && !force && Date.now() - hit.ts < ttl) return hit.data;
  if (hit?.pending) return hit.pending;
  const pending = fetch().then((data) => { CACHE.set(key, { data, ts: Date.now() }); return data; })
    .catch((e) => { if (hit) CACHE.set(key, hit); else CACHE.delete(key); throw e; });
  CACHE.set(key, { ...(hit || {}), pending, ts: hit?.ts || 0 });
  return pending;
}
const peek = (key) => CACHE.get(key)?.data;

// ------------------------------------------------------------------ fresh after waking up
// The Companion App keeps a page alive in the background for days: its connection drops (events sent meanwhile are
// lost) and nothing loads again. So each time the page comes back (visible again, or reconnected), and when
// settings are saved on another screen, the card asks again: newer card code → reload once; a changed dashboard
// config → reload once; changed Plex Center settings (TVs, automations) → the cards redraw in place.
const LIVE = new Set();   // the Plex Center cards on the page
const FULL_OVERLAYS = '.plc-npfull, .plc.phone .plc-detail, .plc-remote, .plc-sheet, .plc-ask';
/** Put a fixed element at (top, left, width, height) in screen pixels, whatever box "fixed" is fixed to and whatever the
 *  card's zoom: place it, measure where it really is, correct, a few times. */
function fitPlace(el, top, left, width, height) {
  for (let i = 0; i < 3; i++) {
    const r = el.getBoundingClientRect();
    if (Math.abs(r.top - top) < 1 && Math.abs(r.left - left) < 1 && Math.abs(r.width - width) < 1 && Math.abs(r.height - height) < 1) return;
    const z = (r.width && el.offsetWidth) ? r.width / el.offsetWidth : 1;
    const cs = getComputedStyle(el), px = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
    const t0 = px(el.style.top, px(cs.top, 0)), l0 = px(el.style.left, px(cs.left, 0));
    Object.assign(el.style, { top: `${t0 + (top - r.top) / z}px`, left: `${l0 + (left - r.left) / z}px`, right: 'auto', bottom: 'auto', boxSizing: 'border-box',
      width: `${el.offsetWidth + (width - r.width) / z}px`, height: `${el.offsetHeight + (height - r.height) / z}px` });
  }
}
/** What's drawn on top at a point of the screen, looking into shadow roots (Home Assistant's header is in one). */
function topAt(x, y) {
  let root = document, hit = null;
  for (let i = 0; i < 40 && root?.elementFromPoint; i++) {
    const e = root.elementFromPoint(x, y);
    if (!e || e === hit) break;
    hit = e;
    if (!e.shadowRoot) break;
    root = e.shadowRoot;
  }
  return hit;
}
/** The box of the screen where `el` is what's on top: from each edge inwards (through the middle of the screen), the
 *  first point where nothing of Home Assistant's (its header, its sidebar) covers it. */
function visibleBox(el, vw, vh) {
  const box = { top: 0, left: 0, right: vw, bottom: vh };
  if (typeof document === 'undefined' || !document.elementFromPoint) return box;
  const mine = (x, y) => { const hit = topAt(x, y); return !!hit && (hit === el || el.contains(hit)); };
  const cx = Math.round(vw / 2), cy = Math.round(vh / 2);
  const scan = (from, to, at) => { for (let v = from, d = from < to ? 2 : -2; from < to ? v < to : v > to; v += d) if (at(v)) return v; return from; };
  box.top = scan(0, cy, (y) => mine(cx, y));
  box.left = scan(0, cx, (x) => mine(x, cy));
  box.right = scan(vw - 1, cx, (x) => mine(x, cy)) + 1;
  box.bottom = scan(vh - 1, cy, (y) => mine(cx, y)) + 1;
  if (box.right - box.left < 200 || box.bottom - box.top < 200) return { top: 0, left: 0, right: vw, bottom: vh };   // something odd: the whole screen
  return box;
}
const FRESH = { hass: null, conns: new WeakSet(), rev: null, dash: null, dashAsked: false, t: null, busy: false, vis: null };
function reloadOnce(why) {
  try { const k = `plc-reloaded:${why}`; if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, '1'); }
  catch { return false; }
  setTimeout(() => { try { location.reload(); } catch { /* */ } }, 300);
  return true;
}
const hashStr = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
function dashPath() { const p = (globalThis.location?.pathname || '').split('/')[1] || ''; return p && p !== 'lovelace' ? p : null; }
/** A fingerprint of this dashboard's config (null: not a dashboard, or it can't be read). */
async function dashPrint(hass) {
  try { const c = await hass.callWS({ type: 'lovelace/config', url_path: dashPath() }); return c ? hashStr(JSON.stringify(c)) : null; }
  catch { return null; }
}
/** A config from the server: the settings changed since the cards drew → redraw them. */
function freshRev(conf) {
  const rev = conf?.settings_rev;
  if (!rev) return;
  if (FRESH.rev && rev !== FRESH.rev) for (const c of LIVE) c._settingsChanged?.();
  FRESH.rev = rev;
}
function freshCheck(delay = 800) { clearTimeout(FRESH.t); FRESH.t = setTimeout(freshRun, delay); }
async function freshRun() {
  const hass = FRESH.hass;
  if (!hass || FRESH.busy || !LIVE.size) return;
  FRESH.busy = true;
  try {
    const conf = await cached(hass, 'config', 0, () => ws(hass, 'config'), { force: true });
    if (conf?.card_version && conf.card_version !== BUILD_NUMBER && reloadOnce(conf.card_version)) return;
    const d = await dashPrint(hass);
    if (d && FRESH.dash && d !== FRESH.dash && reloadOnce(`dash:${d}`)) return;
    if (d) FRESH.dash = d;
    freshRev(conf);
  } catch { /* offline: the next wake asks again */ } finally { FRESH.busy = false; }
}
/** The dashboard's config as it is now is the one this page shows (it loaded it, or applied a change itself). */
function freshDashNow(delay = 2500) {
  clearTimeout(FRESH.dt);
  FRESH.dt = setTimeout(() => { const h = FRESH.hass; if (h) dashPrint(h).then((d) => { if (d) FRESH.dash = d; }); }, delay);
}
function freshWatch(hass) {
  FRESH.hass = hass;
  const conn = hass?.connection;
  if (conn && !FRESH.conns.has(conn)) {
    FRESH.conns.add(conn);
    conn.addEventListener?.('ready', () => freshCheck());   // reconnected after the app was in the background
    conn.subscribeMessage?.((ev) => { if (ev?.settings_rev && ev.settings_rev !== FRESH.rev) freshCheck(300); },
      { type: 'plex_center/settings/subscribe' })?.catch?.(() => {});
    // a dashboard saved while this page was open and awake: Home Assistant applies it here itself
    conn.subscribeEvents?.((ev) => { if ((ev?.data?.url_path ?? null) === dashPath()) freshDashNow(); }, 'lovelace_updated')?.catch?.(() => {});
  }
  if (!FRESH.vis && typeof document !== 'undefined') {
    FRESH.vis = () => { if (document.visibilityState === 'visible') freshCheck(); };
    document.addEventListener('visibilitychange', FRESH.vis);
  }
  if (!FRESH.dashAsked) { FRESH.dashAsked = true; freshDashNow(0); }
}

/** Is the TV itself on? From PiPup / ADB / Android TV Remote, never the Plex player: Plex keeps a paused session
 *  long after the TV is turned off. null = no way to tell (only a Plex player). */
const stateVals = (text, def) => String(text || def).split(',').map((v) => v.trim()).filter(Boolean);
/** The TV's room status entity shows ready (null: the TV has none). */
function roomReady(hass, tv) {
  const st = tv?.status_entity && hass?.states[tv.status_entity];
  if (!tv?.status_entity) return null;
  return !!st && stateVals(tv.ready_value, 'on').includes(st.state);
}
/** What a starting room says: "starting · 3 / 7 · Projector" from its status entity (AV Scenes' sensor attributes). */
function roomProgress(hass, tv) {
  const st = tv?.status_entity && hass?.states[tv.status_entity];
  if (!st) return '';
  const a = st.attributes || {}, cur = a.current_step, tot = a.total_steps;
  const step = typeof cur === 'number' || /^\d+$/.test(String(cur ?? '')) ? `${cur}${tot ? ` / ${tot}` : ''}` : (cur ? String(cur) : '');
  const pct = !step && a.step_progress_pct != null ? `${Math.round(Number(a.step_progress_pct))} %` : '';
  return [st.state, step || pct, a.current_device || a.device || ''].filter(Boolean).join(' · ');
}
function tvPower(hass, tv) {
  if (roomReady(hass, tv)) return true;   // a room (theater) that says it's ready
  const sts = [tv?.pipup, tv?.adb, tv?.remote].map((id) => id && hass?.states[id]).filter((x) => x && !['unavailable', 'unknown'].includes(x.state));
  if (!sts.length) return null;
  return sts.some((x) => !['off', 'standby'].includes(x.state));
}
/** The Plex player's playback, while the TV itself is on (Plex keeps paused sessions of a TV that's off). */
function plexLive(hass, tv) {
  const x = tv?.plex_client && hass?.states[tv.plex_client];
  return isRealPlayback(x) && tvPower(hass, tv) !== false ? x : null;
}
const realOn = (hass, tv) => tvPower(hass, tv) !== false && (!!plexLive(hass, tv) || [tv.pipup, tv.adb].some((id) => id && isRealPlayback(hass.states[id])));
const tvLabel = (tv) => tv?.name || tv?.id || 'TV';

/** Logos for an app playing with nothing to show (no poster, no screen capture). Icons: Simple Icons (CC0); the marks
 *  belong to their owners. [name, colour, app ids / names, SVG path (24 × 24)]. */
const APP_LOGOS = [
  ['HBO Max', '#ffffff', ['com.wbd.stream', 'com.hbo.hbonow', 'hbomax', 'max'], 'M3.784 8.716c-.655 0-1.32.29-2.173.946v-.78H0v6.236h1.715V11.24c.749-.592 1.091-.78 1.372-.78.333 0 .551.209.551.729v3.928h1.715V11.23c.748-.582 1.081-.769 1.372-.769.333 0 .55.208.55.728v3.928H8.99v-4.53c0-1.403-.8-1.871-1.57-1.871-.654 0-1.32.27-2.192.936-.28-.697-.894-.936-1.444-.936zm8.689 0c-1.705 0-3.118 1.466-3.118 3.284 0 1.82 1.413 3.285 3.118 3.285.842 0 1.57-.312 2.131-.988v.82h1.632V8.883h-1.632v.822c-.561-.676-1.29-.988-2.131-.988zm4.064.166c.707 1.102 1.507 2.09 2.443 3.077a26.593 26.593 0 0 0-2.443 3.16h2.069a13.603 13.603 0 0 1 1.673-2.183 14.067 14.067 0 0 1 1.632 2.182H24a25.142 25.142 0 0 0-2.432-3.16A23.918 23.918 0 0 0 24 8.883h-2.047a14.65 14.65 0 0 1-1.674 2.11 13.357 13.357 0 0 1-1.674-2.11zm-3.804 1.279c1.018 0 1.84.82 1.84 1.84a1.837 1.837 0 0 1-1.84 1.839c-1.019 0-1.84-.82-1.84-1.84 0-1.018.821-1.84 1.84-1.84zm0 .415c-.78 0-1.414.633-1.414 1.423s.634 1.424 1.413 1.424c.78 0 1.414-.634 1.414-1.424s-.634-1.424-1.414-1.424z'],
  ['Netflix', '#E50914', ['com.netflix.ninja', 'netflix'], 'm5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z'],
  ['YouTube', '#FF0000', ['com.google.android.youtube.tv', 'youtube'], 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z'],
  ['Apple TV', '#ffffff', ['com.apple.atve.androidtv.appletv', 'appletv'], 'M20.57 17.735h-1.815l-3.34-9.203h1.633l2.02 5.987c.075.231.273.9.586 2.012l.297-.997.33-1.006 2.094-6.004H24zm-5.344-.066a5.76 5.76 0 0 1-1.55.207c-1.23 0-1.84-.693-1.84-2.087V9.646h-1.063V8.532h1.121V7.081l1.476-.602v2.062h1.707v1.113H13.38v5.805c0 .446.074.75.214.932.14.182.396.264.75.264.207 0 .495-.041.883-.115zm-7.29-5.343c.017 1.764 1.55 2.358 1.567 2.366-.017.042-.248.842-.808 1.658-.487.71-.99 1.418-1.79 1.435-.783.016-1.03-.462-1.93-.462-.89 0-1.17.445-1.913.478-.758.025-1.344-.775-1.838-1.484-.998-1.451-1.765-4.098-.734-5.88.51-.89 1.426-1.451 2.416-1.46.75-.016 1.468.512 1.93.512.461 0 1.327-.627 2.234-.536.38.016 1.452.157 2.136 1.154-.058.033-1.278.743-1.27 2.219M6.468 7.988c.404-.495.685-1.18.61-1.864-.585.025-1.294.388-1.723.883-.38.437-.71 1.138-.619 1.806.652.05 1.328-.338 1.732-.825Z'],
  ['Paramount+', '#0064FF', ['com.cbs.ott', 'paramountplus', 'paramount'], 'M16.347 21.373c.057-.084.151-.314-.025-.74l-.53-1.428c-.073-.182.084-.293.19-.173 0 0 1.004 1.157 1.264 1.64l.495.822c.425.028 1.6.06 2.732.06a3.26 3.26 0 0 1-.316-.364c-1.93-2.392-3.154-3.724-3.166-3.737-.391-.426-.572-.508-.87-.643a4.82 4.82 0 0 1-.138-.065v.364c0 .047-.057.073-.086.022l-2.846-5.001a1.598 1.598 0 0 0-.508-.587l-.277-.194-1.354 3.123c.212 0 .354.216.27.409l-1.25 2.893h1.147c.443 0 .883.087 1.294.255l.302.125s-.913 1.878-.913 2.867c0 .181.028.362.075.534h2.104l-.096-.595s1.266.294 2.502.413M12 2.437c-6.627 0-12 5.373-12 12 0 2.669.873 5.133 2.346 7.126.503-.218.783-.542.983-.791l2.234-2.858a.467.467 0 0 1 .179-.138l.336-.146 3.674-4.659.534-.417 1.094-1.524a.482.482 0 0 1 .101-.102l.478-.347a.34.34 0 0 1 .398-.004l.578.407c.308.216.557.504.726.84l2.322 4.077c.051.09.09.129.182.174.454.227.732.268 1.33.913.277.304 1.495 1.666 3.203 3.784.236.318.538.588.963.783A11.948 11.948 0 0 0 24 14.437c0-6.627-5.373-12-12-12M3.236 15.1l-.778-.253-.48.662v-.818l-.778-.253.778-.253v-.818l.48.662.778-.253-.48.662Zm-.185 2.676-.252.778-.253-.778h-.818l.661-.481-.253-.777.663.48.66-.48-.252.777.662.481Zm.156-6.195.253.778-.661-.48-.663.48.253-.778-.66-.48h.817l.253-.778.252.777h.818Zm1.314-1.76L4.04 9.16l-.778.253.48-.661-.48-.663.778.254.48-.662v.818l.778.253-.777.252Zm2.045-2.862-.253.777-.252-.777h-.818l.662-.48-.253-.778.661.48.661-.48-.252.777.662.48Zm2.577-1.313-.48.661V5.49l-.779-.254.778-.253v-.817l.48.66.78-.253-.481.663.48.66zm3.265-.75.253.778-.661-.48-.662.48.252-.777-.66-.481h.818L12 3.637l.252.778h.818zm2.93.595v.816l-.481-.661-.777.252.48-.662-.48-.662.777.253.48-.66v.817l.779.252zm5.426 8.285.778.253.48-.662v.818l.778.253-.778.253v.818l-.48-.662-.778.253.48-.662zm-3.077-6.04-.253-.777h-.818l.662-.48-.253-.778.662.48.662-.48-.254.778.662.48h-.818zm1.792 2.086v-.818l-.777-.252.777-.253V7.68l.481.662.777-.254-.48.663.48.66-.777-.252zm1.469 1.278.253-.777.254.777h.816l-.66.481.252.778-.662-.48-.661.48.253-.778-.662-.48zm.506 6.676-.253.778-.253-.778h-.817l.662-.481-.253-.777.66.48.663-.48-.253.777.661.481zm-12.08-.615.76-1.588c.024-.048-.032-.108-.067-.067l-.664.668c-.313.329-.847 1.25-.95 1.421l-.808 1.335a.109.109 0 0 1 .1.162l-.739 1.238c-.18.309.145.523.189.452 1.157-1.868 1.832-1.719 1.832-1.719l.387-.897c.022-.047-.001-.1-.05-.12-.12-.05-.316-.27.01-.885z'],
  ['Crunchyroll', '#FF5E00', ['com.crunchyroll.crunchyroid', 'crunchyroll'], 'M2.909 13.436C2.914 7.61 7.642 2.893 13.468 2.898c5.576.005 10.137 4.339 10.51 9.819q.021-.351.022-.706C24.007 5.385 18.64.006 12.012 0S.007 5.36 0 11.988 5.36 23.994 11.988 24q.412 0 .815-.027c-5.526-.338-9.9-4.928-9.894-10.538Zm16.284.155a4.1 4.1 0 0 1-4.095-4.103 4.1 4.1 0 0 1 2.712-3.855 8.95 8.95 0 0 0-4.187-1.037 9.007 9.007 0 1 0 8.997 9.016q-.001-.847-.15-1.651a4.1 4.1 0 0 1-3.278 1.63Z'],
  ['Spotify', '#1ED760', ['com.spotify.tv.android', 'spotify'], 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z'],
  ['Twitch', '#9146FF', ['tv.twitch.android.app', 'twitch'], 'M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z'],
];
/** Apps Simple Icons no longer carries: their name, in their colour. [name, colour, app ids / names] */
const APP_WORDS = [
  ['Prime Video', '#00A8E1', ['com.amazon.amazonvideo.livingroom', 'primevideo', 'amazonprimevideo', 'prime']],
  ['Hulu', '#1CE783', ['com.hulu.livingroomplus', 'hulu']],
  ['Disney+', '#3D7BFF', ['com.disney.disneyplus', 'disneyplus', 'disney']],
  ['Peacock', '#ffffff', ['com.peacocktv.peacockandroid', 'peacock', 'peacocktv']],
];
const appKey = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
/** What stands for an app with nothing else to show: your logo (app_logos: {<app id or name>: <image URL>}), else a
 *  built-in logo, else its name in its colour. null for apps we don't know. */
function appLogo(c, app, pkg) {
  const keys = [appKey(pkg), appKey(app)].filter(Boolean);
  const mine = c?.app_logos && typeof c.app_logos === 'object' ? Object.entries(c.app_logos).find(([k]) => keys.includes(appKey(k))) : null;
  if (mine && /^(\/|https:\/\/)/.test(String(mine[1]))) return { url: String(mine[1]), name: app || '' };
  const icon = APP_LOGOS.find(([, , ks]) => ks.some((k) => keys.includes(appKey(k))));
  if (icon) return { name: icon[0], color: icon[1], path: icon[3] };
  const word = APP_WORDS.find(([, , ks]) => ks.some((k) => keys.includes(appKey(k))));
  return word ? { name: word[0], color: word[1] } : null;
}
/** The placeholder under a picture: the app's logo when known, else the TV icon and the app's name. */
function appPh(logo, app, icon) {
  if (logo?.url) return `<img class="plc-applogo" src="${esc(logo.url)}" alt="${esc(logo.name || app || '')}">`;
  if (logo?.path) return `<svg class="plc-applogo" viewBox="0 0 24 24" role="img" aria-label="${esc(logo.name)}" style="color:${logo.color}"><path fill="currentColor" d="${logo.path}"/></svg><span>${esc(logo.name)}</span>`;
  if (logo) return `<span class="plc-appword" style="color:${logo.color}">${esc(logo.name)}</span>`;
  return `<ha-icon icon="${icon}"></ha-icon>${app ? `<span>${esc(app)}</span>` : ''}`;
}
/** Screen captures (PiPup's, ADB's): tested once in a while per player (loads, and isn't blank: protected video such as
 *  Prime Video's comes out black). Returns the URL when the player's capture works, else null; a new test repaints. */
const SHOTS = new Map(), SHOT_WATCH = new Set(), SHOT_MS = 30000;
function shotOf(st) {
  const url = st?.attributes?.entity_picture;
  if (!url || !/^\/api\/media_player_proxy\//.test(url)) return url || null;   // not a capture: use it
  const id = st.entity_id, hit = SHOTS.get(id), now = Date.now();
  if (!hit || (now - hit.at > SHOT_MS && !hit.pending)) {
    const rec = { at: now, ok: hit?.ok ?? null, pending: true };
    SHOTS.set(id, rec);
    testShot(url).then((ok) => { const was = rec.ok; Object.assign(rec, { ok, pending: false, at: Date.now() }); if (was !== ok) for (const f of SHOT_WATCH) f(); });
  }
  return SHOTS.get(id).ok ? url : null;
}
function testShot(url) {
  return new Promise((done) => {
    if (typeof Image !== 'function') { done(true); return; }
    const img = new Image(), t = setTimeout(() => done(false), 8000);
    img.onerror = () => { clearTimeout(t); done(false); };
    img.onload = () => {
      clearTimeout(t);
      try {
        const cv = document.createElement('canvas'); cv.width = 32; cv.height = 18;
        const g = cv.getContext('2d');
        if (!g || !img.naturalWidth) { done(!!img.naturalWidth || !g); return; }
        g.drawImage(img, 0, 0, 32, 18);
        const px = g.getImageData(0, 0, 32, 18).data;
        let max = 0;
        for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i], px[i + 1], px[i + 2]);
        done(max > 40);   // all (nearly) black: protected video
      } catch { done(true); }
    };
    img.src = url;
  });
}
/** Cache key for what another app plays on a TV: changes with the app and the title its players report. null for
 *  Plex (the Plex player has the poster) and when nothing plays. */
function appMetaKey(hass, tv) {
  if (!tv || !hass) return null;
  const live = [tv.pipup, tv.adb, tv.cast].map((id) => id && hass.states[id]).filter((st) => isRealPlayback(st));
  if (!live.length || plexLive(hass, tv)) return null;
  const app = live.map((st) => st.attributes.app_id || st.attributes.app_name).find(Boolean) || '';
  if (/plex/i.test(app)) return null;
  return `appmeta:${tv.id}:${app}:${live.map((st) => st.attributes.media_series_title || st.attributes.media_title).find(Boolean) || ''}`;
}

/** Now playing on a TV, from its players' states (the Plex player supplies the poster and episode; for other apps
 *  the integration's lookup does: Plex library, Plex Discover, Radarr, Sonarr). */
function nowPlaying(hass, tv, cfgRef = null) {
  if (!tv) return null;
  const p = tv.pipup && hass.states[tv.pipup], x = plexLive(hass, tv), a = tv.adb && hass.states[tv.adb], power = tvPower(hass, tv);
  const c = tv.cast && hass.states[tv.cast];
  const src = power === false ? null : [p, x, a, c].find((s) => isRealPlayback(s));
  if (src) {
    const meta = x ? x.attributes : {};
    const at = src.attributes, series = meta.media_series_title;
    const k = !x && appMetaKey(hass, tv), am = k ? peek(k) : null, found = am?.meta;
    const app = am?.app || (at.app_name && !String(at.app_name).includes('.') ? at.app_name : '') || at.app_name || '';
    const known = series || found?.title || am?.title || at.media_title || meta.media_title;
    const state = src.state === 'paused' ? 'Paused' : 'Playing';
    return { tv, live: true, on: power, st: src, title: known || app || 'Playing',
      sub: series ? `S${meta.media_season} · E${meta.media_episode}${meta.media_title ? ` · ${meta.media_title}` : ''}`
        : known ? [am?.episode, found?.year, app].filter(Boolean).join(' · ') : state,
      // no poster: the TV's screen, PiPup's capture if it works, else ADB's; else the app's logo
      art: meta.entity_picture || found?.poster || (x ? null : shotOf(p) || shotOf(a)) || (x && src !== a ? at.entity_picture : null) || null,
      fanart: found?.art || null, found: found || null, logo: x ? null : appLogo(cfgRef, app, at.app_id || p?.attributes?.app_id || a?.attributes?.app_id) };
  }
  const r = tv.remote && hass.states[tv.remote];
  const on = power === false ? null : [p, a, r].find((s) => s && !['off', 'unavailable', 'standby', 'unknown'].includes(s.state));
  return { tv, live: false, on: power, st: on || p || a || r || { state: 'off', attributes: {} },
    title: tvLabel(tv), sub: on ? (on.attributes.app_name || on.state) : 'Off', art: a?.attributes?.entity_picture || null };
}
const seekable = (tv) => ['pipup', 'open', 'plex'].includes(tv?.route);

// ------------------------------------------------------------------------------------------- the card

class PlexCenterCard extends HTMLElement {
  constructor() { super(); this._c = {}; this._built = false; this._lists = new Map(); this._extra = []; }

  static getConfigElement() { return document.createElement(EDITOR_TAG); }
  static getStubConfig() { return {}; }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full', min_columns: 6, rows: 'auto' }; }

  setConfig(config) {
    // Never throw: HA would replace the whole card with "Configuration error". Show the reason instead.
    try {
      this._setConfig(config);
      if (this._cfgErr) { this._cfgErr = null; if (this._built) this._renderTop(); }
    }
    catch (e) {
      console.error('Plex Center card: could not read the config', e);
      this._cfgErr = String(e?.message || e);
      if (!this._raw) { this._raw = normalizeConfig({}); this._c = effectiveConfig(this._raw, false); }
      if (this._built) { try { this._renderTop(); } catch { /* the notice below still shows */ } }
    }
  }

  _setConfig(config) {
    const prev = this._c;
    if (prev) freshDashNow();
    this._raw = normalizeConfig(config);
    this._c = effectiveConfig(this._raw, !!this._phone); this._c._cycle = this._v?.cycle;
    if (prev?._fit) this._c._fit = prev._fit;   // until the Home render works it out again
    if (!this._built) return;
    this._applyLook();
    if (prev && prev.library_view !== this._c.library_view) { this._v.view = cfg(this._c, 'library_view'); this._v.detail = null; this._saveView(); }
    const strip = (c) => { const o = { ...c }; for (const k of STYLE_KEYS) delete o[k]; delete o._fit; return JSON.stringify(o); };   // _fit: worked out by the Home render
    if (strip(prev) !== strip(this._c)) this._renderAll();
  }

  set hass(h) {
    this._hass = h;
    freshWatch(h);
    this._mkPopSub();
    if (!this._built) { if (this.isConnected) this._build(); return; }
    for (const card of this._extra) card.hass = h;
    if (!this._tq) this._tq = setTimeout(() => { this._tq = null; this._updateStates(); }, 250);
  }
  get hass() { return this._hass; }

  connectedCallback() {
    LIVE.add(this);
    if (!this._built && this._hass) this._build();
    if (this._built) this._fitWatch();
    if (this._built && this._wasPortal) { this._wasPortal = false; this._toPortal(); this._renderTop(); }
    this._onPreview ||= () => {
      if (!this._inPreview()) return;
      this._lsig = null; this._pvSig = null; this._bnTimer = {};
      for (const k of Object.keys(this._anim || {})) { clearInterval(this._anim[k]); clearTimeout(this._anim[k]); delete this._anim[k]; }
      this._root?.querySelectorAll('[data-sig], [data-cwsig]').forEach((n) => { delete n.dataset.sig; delete n.dataset.cwsig; });
      this._layout();
      if (this._built && this._phone !== undefined) this._renderAll();
    };
    window.addEventListener('plex-center-preview', this._onPreview);
    this._onShot ||= () => { this._npSig = null; this._appSig = null; if (this._root) this._updateStates(); };
    SHOT_WATCH.add(this._onShot);
    if (!this._orient && typeof matchMedia === 'function') {
      this._orient = matchMedia('(orientation: portrait)');
      this._onOrient = () => { this._lsig = null; this._layout(); };
      this._orient.addEventListener?.('change', this._onOrient);
    }
    if (this._onAnyScroll) { document.removeEventListener('scroll', this._onAnyScroll, true); document.addEventListener('scroll', this._onAnyScroll, true); }
    clearInterval(this._tick); this._tick = setInterval(whenShown(() => this._progress()), 1000);
    clearInterval(this._poll); this._poll = setInterval(whenShown(() => this._refresh()), SESSIONS_MS);
    this._onShown ||= () => { if (!pageHidden() && this._built) { this._refresh(); this._progress(); } };   // back from the background: catch up at once
    document.removeEventListener('visibilitychange', this._onShown); document.addEventListener('visibilitychange', this._onShown);
    if (this._root && !this._ro) this._observeSize();
    // re-attached (dashboards move cards around while loading / resizing): the timers were stopped, so repaint the sections
    if (this._built && this._detached) {
      this._detached = false; this._bnTimer = {};
      this._root.querySelectorAll('[data-sig], [data-cwsig]').forEach((n) => { delete n.dataset.sig; delete n.dataset.cwsig; });
      if (this._v.tab === 'home') this._renderMain();
    }
  }
  disconnectedCallback() {
    LIVE.delete(this);
    this._fitMo?.disconnect(); this._fitMo = null; this._fitOff();
    if (this._portal) { this._unportal(); this._wasPortal = true; }
    const mk = this._mkPopOn; this._mkPopOn = null;
    mk?.then?.((u) => typeof u === 'function' && u()).catch?.(() => {});
    this._detached = true;
    window.removeEventListener('plex-center-preview', this._onPreview);
    this._pvRo?.disconnect(); this._pvRo = null;
    clearInterval(this._npEndT); this._npEnd = null;
    clearTimeout(this._rmIdleT); clearInterval(this._rmTickT); clearInterval(this._rmSleepT); clearTimeout(this._rmAutoT);
    this._rmLock?.release?.().catch?.(() => {}); this._rmLock = null;
    if (this._rmVis) { document.removeEventListener('visibilitychange', this._rmVis); this._rmVis = null; }
    if (this._onShot) SHOT_WATCH.delete(this._onShot);
    clearInterval(this._tick); clearInterval(this._poll); this._tick = this._poll = null;
    if (this._onShown) document.removeEventListener('visibilitychange', this._onShown);
    for (const t of Object.values(this._anim || {})) { clearInterval(t); clearTimeout(t); } this._anim = {}; clearTimeout(this._popTimer);
    if (this._onAnyScroll) document.removeEventListener('scroll', this._onAnyScroll, true);
    this._orient?.removeEventListener?.('change', this._onOrient); this._orient = null;
    this._ro?.disconnect(); this._ro = null; this._io?.disconnect();
  }

  // ---- state

  get _key() { return `${this._c.title || ''}|${this._c.default_tv || ''}`; }
  get _v() {
    if (!VIEW.has(this._key)) {
      const v = { tab: cfg(this._c, 'start_tab'), unwatched: false, sort: 'title', query: '', view: cfg(this._c, 'library_view'),
        detail: null, season: null, hero: 0 };
      if (cfg(this._c, 'remember_view')) {
        try { Object.assign(v, pickSaved(JSON.parse(localStorage.getItem(`plc-view:${this._key}`) || '{}'))); } catch { /* none saved */ }
      }
      VIEW.set(this._key, v);
    }
    return VIEW.get(this._key);
  }
  /** Keep this device's tab, filters, sort and view for next time. */
  _saveView() {
    if (!cfg(this._c, 'remember_view')) return;
    try { localStorage.setItem(`plc-view:${this._key}`, JSON.stringify(pickSaved(this._v))); } catch { /* private mode */ }
  }
  get _conf() { return peek('config'); }
  _tvs() {
    const all = this._conf?.tvs || [];
    const pick = this._c.tvs;
    return pick?.length ? all.filter((t) => pick.includes(t.id)) : all;
  }
  _tv() {
    const tvs = this._tvs();
    if (!tvs.length) return null;
    const fixed = cfg(this._c, 'lock') || cfg(this._c, 'tv_picker') === 'hidden';
    let want = fixed ? null : this._v.tv;
    if (want == null && !fixed) { try { want = localStorage.getItem(`plc-tv:${this._key}`); } catch { want = null; } }
    if (want == null) want = this._c.default_tv;
    return tvs.find((t) => t.id === want || t.name === want) || tvs[0];
  }
  _setTv(tv) {
    this._v.tv = tv.id;
    this._v.avOpen = false; this._v.avFull = false;
    queueMicrotask?.(() => this._paintWatching?.());
    try { localStorage.setItem(`plc-tv:${this._key}`, tv.id); } catch { /* private mode */ }
    this._v.detail = null;
    this._renderAll();
  }
  _libraries() {
    const tv = this._tv();
    const libs = this._conf?.libraries?.[tv?.user || ''];
    if (!Array.isArray(libs)) return [];
    const pick = this._c.libraries;
    return pick?.length ? libs.filter((l) => pick.includes(l.title)) : libs;
  }
  _toast(message) { this.dispatchEvent(new CustomEvent('hass-notification', { detail: { message }, bubbles: true, composed: true })); }
  _npMode() {
    const m = cfg(this._c, 'now_playing');
    return m === 'panel' && !this._phone ? 'panel' : 'off';
  }

  // ---- build once

  _build() {
    this._built = true;
    this.innerHTML = `<ha-card><div class="plc"><style>${CARD_CSS}</style><div class="plc-wrap">
      <div class="plc-side" hidden></div>
      <div class="plc-content"><div class="plc-top"></div><div class="plc-avbar-slot"></div>
        <div class="plc-body"><div class="plc-main"></div><div class="plc-detail-slot"></div></div>
        <div class="plc-bnav-slot"></div></div></div>
      <div class="plc-sheet-slot"></div><div class="plc-npfull-slot"></div><div class="plc-remote-slot"></div></div></ha-card>`;
    this._root = this.querySelector('.plc');
    lazyWatch(this._root);
    if (typeof MutationObserver === 'function') {   // every render: hand new lazy images to the observer
      this._lazyMo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) lazyWatch(n); });
      this._lazyMo.observe(this._root, { childList: true, subtree: true });
    }
    this._applyLook();
    this._observeSize();
    this._fitWatch();
    this._root.addEventListener('click', (e) => this._onClick(e));
    this._root.addEventListener('input', (e) => this._onInput(e));
    this._root.addEventListener('change', (e) => this._onChange(e));
    this._root.addEventListener('pointerdown', (e) => {
      if (e.target.closest?.('.plc-side, .plc-npfull')) this._npPress = Date.now();
      if (!this._rmScrub(e) && !this._onVolDrag(e)) this._onScrub(e);
    });
    const lift = () => {   // after the click has run
      if (this._npPress) setTimeout(() => { this._npPress = false; if (this._npLater) { this._npLater = false; this._npSig = null; this._renderNP(true); } }, 0);
    };
    window.addEventListener('pointerup', lift, true); window.addEventListener('pointercancel', lift, true);
    this._wireGestures();
    this._wireHold();
    this._wireDemos();
    this._root.addEventListener('keydown', (e) => {
      const h = (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.plc-sec-h[data-wtoggle]');
      if (h) { e.preventDefault(); h.click(); }
    });
    this._root.addEventListener('focusin', (e) => { if (e.target.matches?.('[data-search]')) this._showRecent(); });
    this._root.addEventListener('focusout', (e) => { if (e.target.matches?.('[data-search]')) setTimeout(() => { if (!this._root.querySelector('[data-search]:focus')) this._root.querySelector('.plc-recent')?.remove(); }, 250); });
    this._root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this._root.querySelector('.plc-menu')) { this._closeMenu(); return; } });
    this._root.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-epinfo]')) { e.preventDefault(); e.target.click(); } });
    this._root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-search]')) { addRecent(e.target.value); this._root.querySelector('.plc-recent')?.remove(); } });
    for (const ev of ['pointerdown', 'keydown', 'input']) this._root.addEventListener(ev, (e) => { if (e.target.closest?.('.plc-sheet, .plc-detail')) this._armPopup(); }, true);
    this._renderAll();
    this._refresh(true);
  }

  /** Hold buttons: Play (hold_play / hold_ms), Mark watched (hold_mark_ms) and a show's Mark all watched
   *  (hold_markall_ms) act only after being held (an indicator fills while holding). Play: not in Now playing. */
  _holdTarget(e) {
    const rm = e.target.closest?.('[data-rmhold]');
    if (rm) { const ms = Number(rm.dataset.rmhold); return ms > 0 ? { el: rm, ms: Math.max(300, ms), label: rm.dataset.rmlabel || 'it' } : null; }
    for (const [sel, key, label] of HOLDS) {
      const el = e.target.closest?.(sel);
      if (!el) continue;
      if (key === 'hold_ms' && (!cfg(this._c, 'hold_play') || el.closest('.plc-side, .plc-npfull'))) return null;
      const ms = Number(cfg(this._c, key));
      return ms > 0 ? { el, ms: Math.max(300, ms), label } : null;
    }
    return null;
  }
  /** The Demos pane's collection dropdown. */
  _wireDemos() {
    this._root.addEventListener('change', (e) => {
      const el = e.target;
      if (el.matches?.('[data-rmlrange]')) { const [i, k] = el.dataset.rmlrange.split('|'); this._rmLightSet(Number(i), k, Number(el.value)); return; }
      if (!el.matches?.('[data-dmseqsel]')) return;
      this._v.dmSeq = el.value; this._dmPaint(true);
    });
  }
  _wireHold() {
    const cancel = () => {
      if (!this._hold) return;
      clearTimeout(this._hold.t); this._hold.el.classList.remove('plc-hold'); this._hold = null;
      if (this._rmDeferred) { this._rmDeferred = false; this._renderRemote(); }
    };
    // the same button after a re-render (a light changed while it was held): found again by its data attributes
    const KEYS = ['data-rm', 'data-rmstep', 'data-rmitem', 'data-rmrun', 'data-rmsleep', 'data-rmavstart'];
    const again = (el) => {
      if (el.isConnected) return el;
      const sel = KEYS.filter((a) => el.hasAttribute(a)).map((a) => `[${a}="${String(el.getAttribute(a)).replace(/["\\]/g, '\\$&')}"]`).join('');
      return (sel && this._root.querySelector(sel)) || null;
    };
    this._root.addEventListener('pointerdown', (e) => {
      const h = this._holdTarget(e);
      if (!h || e.button > 0) return;
      cancel();
      const { el, ms } = h;
      el.style.setProperty('--hold-ms', `${ms}ms`); el.classList.add('plc-hold');
      this._hold = { el, t: setTimeout(() => {
        el.classList.remove('plc-hold'); this._hold = null;
        const now = again(el);
        this._holdAt = Date.now(); this._holdEl = now;
        if (!now) return;
        this._holdPass = now;
        try { navigator.vibrate?.(30); } catch { /* no vibration here */ }
        now.click();
        if (this._rmDeferred) { this._rmDeferred = false; this._renderRemote(); }
      }, ms) };
    });
    for (const ev of ['pointerup', 'pointercancel']) this._root.addEventListener(ev, () => cancel(), true);
    // leaving the held button cancels; moving between its own icon and text doesn't
    this._root.addEventListener('pointerleave', (e) => { if (this._hold && (e.target === this._hold.el || !this._hold.el.isConnected)) cancel(); }, true);
    this._root.addEventListener('contextmenu', (e) => { if (this._holdTarget(e)) e.preventDefault(); });
    // taps (not keyboard) on a Play button do nothing unless the hold finished
    this._root.addEventListener('click', (e) => {
      const h = this._holdTarget(e);
      if (!h) return;
      if (this._holdPass === h.el) { this._holdPass = null; this._avTapped = false; this._rmHow = 'on'; return; }
      // the finger lifting after a hold finished: not a tap (Tap off, hold on would turn it straight back off)
      if (e.detail && this._holdEl && (this._holdEl === h.el || !this._holdEl.isConnected) && Date.now() - (this._holdAt || 0) < 1500) {
        e.stopImmediatePropagation(); e.preventDefault(); this._holdEl = null; return;
      }
      if (h.el.hasAttribute('data-rmdual')) { this._rmHow = 'off'; return; }   // Tap off, hold on: a tap is the Off
      if (!e.detail) return;   // keyboard (Enter / Space): no hold needed
      if (h.el.hasAttribute('data-avtap')) { this._avTapped = true; return; }   // the Activity button: a tap shows the room
      e.stopImmediatePropagation(); e.preventDefault();
      if (Date.now() - (this._holdAt || 0) > 800) this._toast(`Hold ${h.label} for ${Math.round(h.ms / 100) / 10} s`);
    }, true);
  }

  /** Optional phone gestures: swipe the content left / right to change tab; hide the header while scrolling down. */
  _wireGestures() {
    let x0 = null, y0 = null;
    this._root.addEventListener('touchstart', (e) => {
      if (!cfg(this._c, 'swipe_tabs') || e.touches.length !== 1) { x0 = null; return; }
      if (e.target.closest('.plc-row, .plc-list, .plc-tabs, .plc-bar, .plc-sheet, .plc-detail, input, select')) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    this._root.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const ids = tabOrder(this._c, this._libraries(), this._calOn()).map((t) => (t.id === 'home' ? 'home' : t.key));
      const i = Math.max(0, ids.findIndex((id) => id === this._v.tab || this._libraries().find((l) => l.key === id)?.title === this._v.tab));
      const next = ids[(i + (dx < 0 ? 1 : -1) + ids.length) % ids.length];
      Object.assign(this._v, { tab: next, detail: null, genre: '', decade: '', rating: '', short: false });
      this._renderTop(); this._renderMain(); this._renderDetail(); this._refresh();
    }, { passive: true });
    this._scrollY = new WeakMap();
    this._onAnyScroll = (e) => {
      if (!cfg(this._c, 'hide_on_scroll') || !this.isConnected) return;
      const el = e.target === document ? document.scrollingElement : e.target;
      if (!el || typeof el.scrollTop !== 'number' || !(el.contains?.(this) || this.contains?.(el))) return;
      if (el.closest?.('.plc-row, .plc-list, .plc-sheet, .plc-tabs')) return;
      const y = el.scrollTop, last = this._scrollY.get(el) ?? y;
      this._scrollY.set(el, y);
      if (Math.abs(y - last) < 6) return;
      this._root.classList.toggle('hdr-hidden', y > last && y > 80);
    };
    document.addEventListener('scroll', this._onAnyScroll, true);
  }

  /** Plex Center's settings changed (on another screen): draw again with them, not while typing in a field here. */
  _settingsChanged() {
    clearTimeout(this._setT);
    const a = document.activeElement;
    if (a && this.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { this._setT = setTimeout(() => this._settingsChanged(), 2000); return; }
    if (this._built) this._renderAll();
  }

  async _refresh(first = false) {
    if (!this._hass) return;
    try {
      const had = !!this._conf;
      await cached(this._hass, 'config', first ? 0 : REFRESH_MS, () => ws(this._hass, 'config'), { force: first && !had });
      this._err = null;
      freshRev(peek('config'));
      if (!had || first) this._renderAll();
      if (watchOn(this._c, watchPage(this._v.tab)) || headerLayout(this._c, this._c._screen).some((h) => h.id === 'watchchip' && !h.hidden)) {
        const before = JSON.stringify(peek('sessions') || []);
        await cached(this._hass, 'sessions', SESSIONS_MS - 1000, () => ws(this._hass, 'sessions'));
        if (JSON.stringify(peek('sessions') || []) !== before) { this._paintWatching(); this._renderNP(); }
      }
      this._fetchResumes();
    } catch (e) {
      this._err = /unknown command|not_set_up|Unknown command/i.test(e?.message || e?.code || '')
        ? 'Set up the Plex Center integration first (Settings → Devices & services → Add integration → Plex Center).'
        : `Plex Center: ${e?.message || e}`;
      this._renderMain();
    }
  }

  _applyLook() {
    const r = this._root;
    if (!r) return;
    r.setAttribute('style', cardVars(this._c));
    this.querySelector('ha-card')?.setAttribute('style', haCardStyle(this._c));
    r.classList.toggle('shadows', !!cfg(this._c, 'box_shadows'));
    r.classList.toggle('tshadow', !!cfg(this._c, 'text_shadows'));
    this._layout();
  }

  _observeSize() {
    if (typeof ResizeObserver === 'undefined' || this._ro) return;
    this._ro = new ResizeObserver(() => this._layout());
    this._ro.observe(this);
  }

  _layout() {
    if (this._root?.classList.contains('bnavfix')) this._bnavFit();
    const raw = this._raw || this._c;
    const want = cfg(raw, 'layout');
    const w = this.offsetWidth || this._root?.offsetWidth || 1000;
    const pv = this._inPreview() && PREVIEW.screen;   // the editor's preview: the screen type being edited
    const phone = pv ? pv.startsWith('phone') : want === 'phone' || (want === 'auto' && ((w > 0 && w < PHONE_MAX_W) || isPhoneDevice()));
    if (!this._root) return;
    const portrait = pv ? pv.endsWith('portrait') : isPortrait();
    const sig = screenOf(phone, portrait), fit = this._c?._fit;
    this._c = effectiveConfig(raw, phone, portrait); this._c._cycle = this._v?.cycle;
    this._fitPreview();
    if (fit && this._lsig === sig) this._c._fit = fit;   // same screen: keep the row sizes (a banner repaint would otherwise drop its Width and height)
    this._root.setAttribute('style', cardVars(this._c));
    this._onAccent();
    if (this._phone === phone && this._lsig === sig) return;
    const first = this._lsig === undefined, changed = this._lsig !== sig;
    this._lsig = sig;
    if (first || changed) { const v = this._v; v.view = cfg(this._c, 'library_view'); if (cfg(this._c, 'remember_view')) { try { const sv = JSON.parse(localStorage.getItem(`plc-view:${this._key}`) || '{}'); if (sv.view) v.view = sv.view; } catch { /* */ } } }
    this._phone = phone;
    this._root.classList.toggle('phone', phone);
    this._root.classList.toggle('tablet', !phone);
    this._root.dataset.screen = sig;
    if (!pv && SHOWN.screen !== sig) { SHOWN.screen = sig; window.dispatchEvent(new CustomEvent('plex-center-screen', { detail: sig })); }
    if (this._built) this._renderAll();
  }

  /** Text on the accent color: near-black or white, whichever reads better (amber needs dark text, blue white). */
  _onAccent() {
    if (!this._root || typeof getComputedStyle !== 'function') return;
    const probe = this._pAcc ||= Object.assign(document.createElement('span'), { hidden: true });
    if (!probe.isConnected) this._root.appendChild(probe);
    const pick = (cssVar) => {
      probe.style.color = `var(${cssVar})`;
      const m = getComputedStyle(probe).color.match(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)/);
      if (!m) return null;
      const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const L = 0.2126 * lin(+m[1]) + 0.7152 * lin(+m[2]) + 0.0722 * lin(+m[3]);
      return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#111111' : '#ffffff';   // the higher contrast ratio wins
    };
    const a = pick('--plc-a'), f = pick('--plc-flag-c, var(--plc-a)');
    if (a) this._root.style.setProperty('--plc-on-a', a);
    if (f) this._root.style.setProperty('--plc-on-flag', f);
  }
  /** In the card editor's preview (Home Assistant sets preview, or the card sits in its preview / dialog). */
  _inPreview() {
    if (this.preview === true) return true;
    for (let n = this, i = 0; n && i < 40; i++) {
      const tag = n.localName || '';
      if (tag === 'hui-card-preview' || tag === 'hui-dialog-edit-card' || n.preview === true) return true;
      n = n.parentElement || n.getRootNode?.()?.host || null;
    }
    return false;
  }
  _still() { return !!(PREVIEW.still && this._inPreview()); }
  /** The preview: drawn at the edited screen type's real width, then scaled down to fit the preview pane. */
  _fitPreview() {
    const pv = this._inPreview() && PREVIEW.screen && SCREEN_PX[PREVIEW.screen];
    this._root?.classList.toggle('plc-still', this._still());
    if (!pv) {
      if (this._pvOn) { this._pvOn = false; for (const k of ['width', 'zoom']) this.style[k] = ''; this.style.removeProperty('--plc-vh'); this._pvRo?.disconnect(); this._pvRo = null; }
      return;
    }
    const box = this.parentElement || this.getRootNode?.()?.host;
    // zoom (not transform): the card takes up only its shrunk size in the pane
    const [W] = pv, avail = box?.clientWidth || W, k = Math.min(1, avail / W);   // no width yet: full size until it's measured
    const want = [W, k.toFixed(4)].join('|');
    if (this._pvSig !== want) {
      this._pvSig = want; this._pvOn = true;
      Object.assign(this.style, { display: 'block', width: `${W}px`, zoom: String(k) });
      this.style.setProperty('--plc-vh', `${pv[1]}px`);   // the screen's height, not this window's
    }
    if (!this._pvRo && typeof ResizeObserver !== 'undefined' && box) {
      this._pvRo = new ResizeObserver(() => this._fitPreview());
      this._pvRo.observe(box);
    }
  }

  _renderAll() { this._avFetch(); this._renderTop(); this._renderMain(); this._renderDetail(); this._renderNP(true); }

  // ---- header

  /** Each header item's HTML ('' when it has nothing to show here). */
  _headerPieces() {
    const tvs = this._tvs(), cur = this._tv();
    const mode = cfg(this._c, 'lock') ? 'hidden' : cfg(this._c, 'tv_picker');
    const how = cfg(this._c, 'tv_label');
    const dot = (tv) => this._indicator(tv);
    const rmark = (t) => (this._resumeFor(t) && (!realOn(this._hass, t) || this._stuck(t)) ? '<ha-icon class="plc-tv-resume" icon="mdi:play-pause" title="Off · ready to resume"></ha-icon>' : '');
    // the icon is the TV's status (cast icon or dot): Icon only, Icon and name, or Name only
    const face = (t) => (how === 'icon' ? `${dot(t)}${rmark(t)}` : how === 'name' ? `${esc(tvLabel(t))}${rmark(t)}` : `${dot(t)}${esc(tvLabel(t))}${rmark(t)}`);
    const cls = how === 'icon' ? ' icononly' : '';
    let picker = '';
    if (tvs.length > 1 && mode !== 'hidden') {
      picker = mode === 'chip' || mode === 'dropdown'
        ? `<button class="plc-chip plc-menuchip${cls}" data-tvsheet title="${esc(tvLabel(cur))}">${how === 'name' ? '' : dot(cur)}${how === 'icon' ? '' : `<span class="plc-menuchip-n">${esc(tvLabel(cur))}</span>`}${rmark(cur)}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`
        : `<div class="plc-tvs">${tvs.map((t) => `<button class="plc-chip${cls}${t === cur ? ' on' : ''}" data-tv="${esc(t.id)}" title="${esc(tvLabel(t))}">${face(t)}</button>`).join('')}</div>`;
    } else if (cur && mode !== 'hidden') picker = `<span class="plc-chip${cls} on" title="${esc(tvLabel(cur))}">${face(cur)}</span>`;
    const title = this._c.title === undefined ? DEFAULTS.title : this._c.title;
    const libs = this._libraries();
    if (this._v.tab !== 'home' && this._conf && !(this._v.tab === 'calendar' && this._calOn()) && !libs.some((l) => l.key === this._v.tab || l.title === this._v.tab)) this._v.tab = 'home';
    const on = (l) => this._v.tab === l.key || this._v.tab === l.title;
    const v = this._v, inLib = v.tab !== 'home' && v.tab !== 'calendar';
    const style = cfg(this._c, 'surprise_style'), icon = cfg(this._c, 'surprise_icon') || DEFAULTS.surprise_icon;
    const label = cfg(this._c, 'surprise_label') || DEFAULTS.surprise_label;
    const searchIcon = cfg(this._c, 'search_mode') === 'icon';
    const tabsMode = cfg(this._c, 'tabs_mode') || 'tabs';
    const popItems = inLib ? this._popItems() : [];
    const ordered = tabOrder(this._c, libs, this._calOn());
    const curTab = v.tab === 'home' ? { id: 'home', title: 'Home' } : ordered.find((t) => t.id !== 'home' && on(t)) || { id: 'home', title: 'Home' };
    const tabsHtml = tabsMode === 'bottom' ? ''
      : tabsMode === 'single' ? pageButtonsHtml(this._c, [{ id: curTab.id, title: curTab.title, icon: tabIcon(curTab, this._c), on: true,
        attr: `data-pagedrop aria-haspopup="menu" title="${esc(curTab.title)}: tap for the other pages"` }]).replace('class="plc-tabs', 'class="plc-tabs plc-pagesingle')
      : tabsMode === 'expand' ? (v.tabx
        ? `<div class="plc-tabx">${ordered.map((t) => {
          const id = t.id === 'home' ? 'home' : t.key, cur = t.id === 'home' ? v.tab === 'home' : on(t);
          return `<button class="plc-icon-btn plc-tabx-i${cur ? ' on' : ''}" ${cur ? 'data-tabx' : `data-tab="${esc(id)}"`} title="${esc(t.title)}"><ha-icon icon="${tabIcon(t, this._c)}"></ha-icon></button>`;
        }).join('')}</div>`
        : `<button class="plc-icon-btn plc-tabxbtn" data-tabx title="${esc(curTab.title)} (tap for the other pages)"><ha-icon icon="${tabIcon(curTab, this._c)}"></ha-icon></button>`)
      : tabsMode === 'button' ? `<button class="plc-icon-btn plc-menubtn" data-tabmenu title="${esc(curTab.title)}"><ha-icon icon="${tabIcon(curTab, this._c)}"></ha-icon></button>`
      : tabsMode === 'chip' || tabsMode === 'dropdown' ? `<button class="plc-chip plc-menuchip" data-tabmenu><ha-icon icon="${tabIcon(curTab, this._c)}"></ha-icon><span class="plc-menuchip-n">${esc(curTab.title)}</span><ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`
        : this._pageButtons(ordered, on);
    const searchHtml = searchIcon && !v.searchOpen && !v.query
      ? `<button class="plc-icon-btn" data-searchopen title="Search"><ha-icon icon="mdi:magnify"></ha-icon></button>`
      : `<input class="plc-search" type="search" placeholder="${inLib ? 'Search' : 'Search all libraries'}" value="${esc(v.query)}" data-search>${
        searchIcon ? '<button class="plc-icon-btn" data-searchclose title="Close search"><ha-icon icon="mdi:close"></ha-icon></button>' : ''}`;
    if (mode === 'button' && picker && tvs.length > 1) {
      picker = `<button class="plc-icon-btn plc-menubtn plc-tvbtn" data-tvsheet title="${esc(tvLabel(cur))}">${cfg(this._c, 'tv_indicator') === 'dot' ? `${dot(cur)}<ha-icon icon="mdi:television"></ha-icon>` : dot(cur)}</button>`;
    }
    const activeOf = { watched: v.unwatched, genre: v.genre, decade: v.decade, rating: v.rating, length: v.short, sort: v.sort && v.sort !== 'title' };
    const active = popItems.filter((h) => activeOf[h.id]).length;
    const fIcon = headerLayout(this._c, this._c._screen).find((h) => h.id === 'filterbtn')?.style === 'icon';
    const filterBtn = fIcon ? `<button class="plc-icon-btn plc-fbtn" data-fpop title="${active ? `${active} filter${active === 1 ? '' : 's'} on` : 'Filters'}"><ha-icon icon="mdi:filter-variant"></ha-icon>${
      active ? `<span class="plc-fcount">${active}</span>` : ''}</button>` : `<button class="plc-chip plc-menuchip plc-fbtn" data-fpop title="${active ? `${active} filter${active === 1 ? '' : 's'} on` : 'Filters'}"><ha-icon icon="mdi:filter-variant"></ha-icon><span class="plc-menuchip-n">Filters</span>${
      active ? `<span class="plc-fcount">${active}</span>` : ''}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`;
    const styleOf = Object.fromEntries(headerLayout(this._c, this._c._screen).map((h) => [h.id, h.style]));
    return {
      title: title && cfg(this._c, 'show_title') ? `<h1 class="plc-title">${esc(title)}</h1>` : '',
      tabs: tabsHtml,
      search: searchHtml,
      watched: inLib ? this._fpiece('watched', styleOf.watched) : '',
      genre: inLib ? this._fpiece('genre', styleOf.genre) : '',
      decade: inLib ? this._fpiece('decade', styleOf.decade) : '',
      rating: inLib ? this._fpiece('rating', styleOf.rating) : '',
      length: inLib ? this._fpiece('length') : '',
      filterbtn: popItems.length ? filterBtn : '',
      achips: inLib ? this._chipsHtml() : '',
      watchchip: (() => { const n = this._watchList().length; return n ? `<button class="plc-chip plc-menuchip" data-watchpop title="Watching now"><ha-icon icon="mdi:account-eye"></ha-icon><span class="plc-menuchip-n">Watching</span><span class="plc-fcount">${n}</span><ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>` : ''; })(),
      remote: '<button class="plc-icon-btn" data-remoteopen title="Showtime Remote"><ha-icon icon="mdi:remote-tv"></ha-icon></button>',
      activity: this._avButtonHtml(styleOf.activity),
      surprise: !cfg(this._c, 'surprise') || !libs.length ? ''
        : style === 'icon' ? `<button class="plc-icon-btn" data-surprise title="${esc(label)}"><ha-icon icon="${esc(icon)}"></ha-icon></button>`
          : `<button class="plc-chip" data-surprise>${style === 'both' ? `<ha-icon icon="${esc(icon)}"></ha-icon>` : ''}${esc(label)}</button>`,
      sort: inLib ? this._fpiece('sort', styleOf.sort) : '',
      view: inLib ? `<button class="plc-icon-btn" data-view="${v.view === 'list' ? 'grid' : 'list'}" title="${v.view === 'list' ? 'Show as a grid' : 'Show as a list'}"><ha-icon icon="mdi:${v.view === 'list' ? 'view-grid-outline' : 'view-list-outline'}"></ha-icon></button>` : '',
      tvs: picker,
    };
  }

  /** A popover menu under its button: a title and rows (icon, name, second line, tick on the current one). */
  _menu(anchor, title, rows) {
    this._closeMenu();
    if (!/data-avpick/.test(rows.map((r) => r.attr || '').join(' ')) && this._avPickDone) { const d = this._avPickDone; this._avPickDone = null; d(undefined); }
    const root = this._root, scale = (Number(cfg(this._c, 'scale')) || 100) / 100;
    root.insertAdjacentHTML('beforeend', `<div class="plc-menu" role="menu"><div class="plc-menu-h">${esc(title)}</div>${rows.map((r) => `<button class="plc-menu-i${r.on ? ' on' : ''}" role="menuitem" ${r.attr}>
      ${r.lead || `<ha-icon icon="${esc(r.icon)}"></ha-icon>`}<span class="plc-menu-t"><b>${esc(r.label)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>${r.on ? '<ha-icon class="tick" icon="mdi:check"></ha-icon>' : ''}${r.dot || ''}</button>`).join('')}</div>`);
    this._placeMenu(root.querySelector('.plc-menu'), anchor, scale);
  }
  /** Put an open menu under its button, or above it when the button is low on the screen (the bottom bar). */
  _placeMenu(m, anchor, scale = (Number(cfg(this._c, 'scale')) || 100) / 100) {
    const root = this._root, a = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
    const maxW = Math.min(320, rr.width / scale - 16);
    Object.assign(m.style, { width: 'max-content', minWidth: `${Math.min(maxW, a.width / scale)}px`, maxWidth: `${maxW}px` });
    const w = Math.min(maxW, m.offsetWidth || maxW);
    let left = (a.left - rr.left) / scale;
    left = Math.max(8, Math.min(left, rr.width / scale - w - 8));
    Object.assign(m.style, { top: `${(a.bottom - rr.top) / scale + 6}px`, left: `${left}px` });
    const vh = (typeof window !== 'undefined' && window.innerHeight) || 0;
    if (vh && a.bottom > vh * 0.6) m.style.top = `${Math.max(4, (a.top - rr.top) / scale - m.offsetHeight - 6)}px`;   // footer: open upward
    this._menuAnchor = anchor;
    m.querySelector('.plc-menu-i.on, .plc-menu-i')?.focus?.({ preventScroll: true });
  }
  _closeMenu() { this._root?.querySelector('.plc-menu')?.remove(); this._menuAnchor = null; }

  /** Page menu "single": every page as a button in the Page menu style, dropped down from (or up over) the current one. */
  _pageDrop(anchor) {
    if (this._menuAnchor && this._root.querySelector('.plc-pagedrop')) { this._closeMenu(); return; }   // tapped again: close
    this._closeMenu();
    const v = this._v, libs = this._libraries();
    const items = tabOrder(this._c, libs, this._calOn()).map((t) => {
      const id = t.id === 'home' ? 'home' : t.key;
      return { id, title: t.title, icon: tabIcon(t, this._c), on: t.id === 'home' ? v.tab === 'home' : (v.tab === t.key || v.tab === t.title), attr: `data-tab="${esc(id)}"` };
    });
    this._root.insertAdjacentHTML('beforeend', `<div class="plc-menu plc-pagedrop" role="menu">${pageButtonsHtml(this._c, items)}</div>`);
    this._placeMenu(this._root.querySelector('.plc-pagedrop'), anchor);
    this._menuAnchor = anchor;
  }

  /** The page menu as buttons, in the Page menu style (Appearance → Page menu). */
  _pageButtons(ordered, on) {
    const v = this._v;
    return pageButtonsHtml(this._c, ordered.map((t) => {
      const id = t.id === 'home' ? 'home' : t.key;
      return { id, title: t.title, icon: tabIcon(t, this._c), on: t.id === 'home' ? v.tab === 'home' : on(t), attr: `data-tab="${esc(id)}"` };
    }));
  }

  /** Tabs menu: Home and each library. */
  _tabMenu(anchor) {
    const v = this._v, libs = this._libraries();
    this._menu(anchor, 'Go to', tabOrder(this._c, libs, this._calOn()).map((t) => {
      const id = t.id === 'home' ? 'home' : t.key, on = t.id === 'home' ? v.tab === 'home' : (v.tab === t.key || v.tab === t.title);
      return { icon: tabIcon(t, this._c), label: t.title, sub: t.id === 'home' ? 'Continue watching, new and coming soon' : t.id === 'calendar' ? 'Upcoming episodes and movie releases' : t.type === 'movie' ? 'Movies' : t.type === 'show' ? 'TV shows' : '', on, attr: `data-tab="${esc(id)}"` };
    }));
  }

  /** The Plex session playing on a TV (matched by the TV's Plex user). */
  /** Which of our TVs a Plex session is playing on: by the TV's Plex user, else the player's name, else what the TV is playing. */
  _tvForSession(x) {
    if (!x) return null;
    if (x._tv) return this._tvs().find((t) => t.id === x._tv) || null;
    const tvs = this._tvs(), low = (v) => String(v || '').trim().toLowerCase(), squash = (v) => low(v).replace(/[^a-z0-9]/g, '');
    const byUser = tvs.filter((t) => t.user && x.user && low(t.user) === low(x.user));
    if (byUser.length === 1) return byUser[0];
    const player = squash(x.player);
    const byPlayer = player && tvs.filter((t) => [t.name, t.id, t.pipup, t.adb, t.plex_client].some((n) => { const q = squash(n); return q.length >= 3 && (q.includes(player) || player.includes(q)); }));
    if (byPlayer && byPlayer.length === 1) return byPlayer[0];
    const title = low(x.show || x.title);
    const byTitle = tvs.filter((t) => { const np = nowPlaying(this._hass, t); return np?.live && title && low(np.title) === title; });
    return byTitle.length === 1 ? byTitle[0] : (byUser[0] || null);
  }
  _sessionFor(tv) { return tv ? (peek('sessions') || []).find((x) => this._tvForSession(x)?.id === tv.id) || null : null; }

  /** Move menu: the other TVs; picking one moves what's playing there. */
  _moveMenu(anchor) {
    const cur = this._tv();
    this._menu(anchor, 'Move to', this._tvs().filter((t) => t.id !== cur?.id).map((t) => {
      const busy = realOn(this._hass, t);
      return { lead: `<span class="plc-menu-ind">${this._indicator(t, false)}</span>`, label: tvLabel(t), sub: busy ? 'Playing something else: it will stop' : this._tvSub(t),
        attr: `data-moveto="${esc(t.id)}"` };
    }));
  }

  /** Stop the title here and start it on another TV, at the same place when that TV can seek. */
  async _moveTo(to) {
    const from = this._tv(), np = nowPlaying(this._hass, from), sess = this._sessionFor(from);
    if (!to || !sess?.key) return;
    const pos = Math.floor(livePosition(np?.st) ?? 0);
    const what = sess.type === 'episode' ? `${sess.show} S${sess.season}E${sess.episode}` : sess.title;
    this._toast(`Moving ${what} to ${tvLabel(to)}…`);
    try {
      await this._hass.callService('plex_center', 'control', { tv: from.id, action: 'stop' });
      this._setTv(to);
      this._v.npOpen = to.id;
      this._v.npFull = !this._panelVisible(); this._npFullAt = Date.now();
      await this._hass.callService('plex_center', 'play', { tv: to.id, key: String(sess.key), mode: 'play' });
      if (pos > 30 && seekable(to)) {
        for (let i = 0; i < 20 && !nowPlaying(this._hass, to)?.live; i++) await new Promise((r) => setTimeout(r, 1000));
        const now = livePosition(nowPlaying(this._hass, to)?.st) ?? 0;
        if (Math.abs(now - pos) > 20) await this._hass.callService('plex_center', 'control', { tv: to.id, action: 'seek', value: pos });
      }
      this._renderNP(true);
    } catch (e) { this._toast(`Could not move: ${e?.message || e}`); }
  }

  /** What was playing when the TV was turned off (the integration keeps it), if this card shows it. */
  _resumeFor(tv) {
    if (!tv || cfg(this._c, 'watching_resume') === 'drop') return null;
    const r = (peek('resumes') || {})[tv.id];
    if (!r || (r.kind === 'app' && !cfg(this._c, 'watching_resume_apps'))) return null;
    const h = Number(cfg(this._c, 'watching_forget_h')) || 0;
    if (h > 0 && Date.now() - Date.parse(r.at) > h * 3600000) return null;
    return r;
  }
  /** The TV was woken but Plex still reports the paused title it was turned off with (its app is gone). */
  _stuck(tv) {
    const r = this._resumeFor(tv), x = plexLive(this._hass, tv);
    return !!(r && r.kind === 'plex' && x && x.state === 'paused' && String(x.attributes.media_content_id) === String(r.key));
  }
  /** The TV's dot: playing, off with something to resume, on, or off. */
  _dotCls(t) {
    if (realOn(this._hass, t) && !this._stuck(t)) return 'play';
    const p = tvPower(this._hass, t);
    if (this._resumeFor(t) && (p !== true || this._stuck(t))) return 'resume';
    if (p === true) return 'on';
    return p === null && t.state && !['off', 'unavailable', 'standby'].includes(t.state) ? 'on' : '';
  }
  /** A TV's status in the TV menus. */
  _tvSub(t) {
    const r = this._resumeFor(t), p = tvPower(this._hass, t);
    if (r && p !== true) return `Off · Resume ${r.show || r.title || r.app || ''}`.trim();
    if (r) return `Ready to resume ${r.show || r.title || r.app || ''}`.trim();
    if (p === false) return 'Off';
    if (p === true) return 'On';
    return t.state ? t.state[0].toUpperCase() + t.state.slice(1) : '';
  }
  /** "Paused at 6:29 of 43:46" */
  _pausedAt(r) {
    const pos = Number(r.position) || 0, dur = Number(r.duration) || 0;
    return pos ? `Paused at ${fmtTime(pos)}${dur ? ` of ${fmtTime(dur)}` : ''}` : 'Paused';
  }
  /** A Plex record's poster (from Plex, fetched once). */
  _resumeArt(tv, r) {
    if (r.kind !== 'plex' || !r.key) return null;
    const key = `item:${tv.id}:${r.key}`, d = peek(key);
    if (d) return d.poster || d.art || null;
    if (!this._upLoading?.has(key)) {
      (this._upLoading ||= new Set()).add(key);
      cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: r.key }))
        .then(() => { this._paintWatching(); this._renderNP(true); }).catch(() => {}).finally(() => this._upLoading.delete(key));
    }
    return null;
  }
  async _fetchResumes(force = false) {
    if (!this._hass) return;
    const before = JSON.stringify(peek('resumes') || {});
    try { await cached(this._hass, 'resumes', SESSIONS_MS - 1000, () => ws(this._hass, 'resumes'), { force }); } catch { return; }
    if (JSON.stringify(peek('resumes') || {}) !== before) { this._paintWatching(); this._renderNP(true); this._renderTop(); }
  }
  _resume(tvId) {
    const tv = this._tvs().find((x) => x.id === tvId);
    if (!tv) return;
    if (tv.id !== this._tv()?.id) this._setTv(tv);
    this._v.npOpen = tv.id;
    this._toast(`Turning on ${tvLabel(tv)} and resuming…`);
    const stop = this._roomWatch(tv);
    this._hass.callService('plex_center', 'resume', { tv: tv.id })
      .then(() => this._fetchResumes(true)).catch((e) => this._toast(`Could not resume: ${e?.message || e}`)).finally(stop);
  }

  /** The header's Watching now chip: its count follows the sessions. */
  _renderTopChip() {
    const chip = this._root?.querySelector('[data-watchpop]');
    const n = this._watchList().length;
    if (chip) { if (n) chip.querySelector('.plc-fcount').textContent = String(n); else this._renderTop(); }
    else if (n && headerLayout(this._c, this._c._screen).some((h) => h.id === 'watchchip' && !h.hidden)) this._renderTop();
  }
  /** The Watching now popover (from the header chip): the same cards; tapping one opens its TV's controls. */
  _watchPopover() {
    this._sheet(`<div class="plc-detail-body plc-watchpop"><div class="plc-fpanel-h"><h2 class="plc-big">Watching now</h2><span class="plc-sp"></span>
      <button class="plc-btn" data-close-sheet>Close</button></div><div class="plc-sec" data-wpop></div></div>`, null, false, 'fit');
    this._paintWatching(this._root.querySelector('.plc-watchpop [data-wpop]'));
  }

  /** A TV's status: the dot, or (TV indicator: Cast) a cast / cast-off icon in the same colours that opens Now playing
   *  for that TV. data-dot: kept up to date by _updateStates. */
  _indicator(tv, canTap = true) {
    if (!tv) return '';
    const cls = this._dotCls(tv), ready = this._resumeFor(tv) && (!realOn(this._hass, tv) || this._stuck(tv));
    const tap = canTap && cfg(this._c, 'tv_np_tap'), title = `${tap ? `Now playing on ${tvLabel(tv)}` : tvLabel(tv)}${ready ? ' · ready to resume' : ''}`;
    const act = tap ? ` data-npfor="${esc(tv.id)}" role="button" tabindex="0"` : '';
    if (cfg(this._c, 'tv_indicator') !== 'dot') {
      return `<ha-icon class="plc-cast ${cls}${tap ? ' tap' : ''}" icon="${cls ? 'mdi:cast' : 'mdi:cast-off'}" data-dot="${esc(tv.id)}"${act} title="${esc(title)}"></ha-icon>`;
    }
    const dot = `<span class="plc-dot ${cls}" data-dot="${esc(tv.id)}"${tap ? '' : ` title="${esc(title)}"`}></span>`;
    return tap ? `<span class="plc-dothit"${act} title="${esc(title)}">${dot}</span>` : dot;
  }
  /** Make this page that TV's, then open its Now playing (the TV icons, Watching now cards). Opened this way it stays up
   *  with nothing playing (the TV off: Turn on, the remote), until closed. */
  _openNpFor(tv, force = false) {
    if (!tv) return;
    this._closeMenu?.();
    if (tv.id !== this._tv()?.id) this._setTv(tv);
    this._v.npHidden = null; this._v.npOpen = tv.id; this._v.npForce = force ? tv.id : null;   // from the TV icon: stays up even with nothing playing
    if (!this._panelVisible()) { this._v.npFull = true; this._npFullAt = Date.now(); }
    this._renderNP(true);
  }

  /** TV picker menu: every TV, its state and who is watching. */
  _tvSheet(anchor) {
    const cur = this._tv(), sessions = peek('sessions') || [];
    this._menu(anchor, 'Play on', this._tvs().map((t) => {
      const s2 = this._sessionFor(t);
      const live = realOn(this._hass, t) && !this._stuck(t);
      const sub = live && s2 ? `${s2.user} · ${s2.show || s2.title}` : live ? 'Playing' : this._tvSub(t);
      return { lead: `<span class="plc-menu-ind">${this._indicator(t)}</span>`, label: tvLabel(t), sub, on: t === cur, attr: `data-tvpick="${esc(t.id)}"` };
    }));
  }

  /** The Filters popover: every library filter and the sort in one panel; changes apply at once. */
  _filtersPopover() {
    const v = this._v, items = this._popItems();
    const rows = items.map((h) => {
      if (h.id === 'view') return `<label>${FLABEL.view}</label><div class="plc-chips"><button class="plc-chip${v.view !== 'list' ? ' on' : ''}" data-view="grid">Grid</button><button class="plc-chip${v.view === 'list' ? ' on' : ''}" data-view="list">List</button></div>`;
      const piece = h.id === 'watched' && h.style !== 'chip'
        ? `<div class="plc-chips"><button class="plc-chip${!v.unwatched ? ' on' : ''}" data-unw="0">All</button><button class="plc-chip${v.unwatched ? ' on' : ''}" data-unw="1">Unwatched</button></div>`
        : this._fpiece(h.id, h.style, true);
      return piece ? `<label>${FLABEL[h.id]}</label><div class="plc-fcell">${piece}</div>` : '';
    }).join('');
    this._sheet(`<div class="plc-detail-body plc-fpanel"><div class="plc-fpanel-h"><h2 class="plc-big">Filters</h2><span class="plc-sp"></span>
        <button class="plc-btn" data-fclear>Clear</button><button class="plc-btn main" data-close-sheet>Done</button></div>
      <div class="plc-fgrid">${rows || '<div class="plc-msg">Nothing is placed in the Filters popup.</div>'}</div></div>`, null, false, 'fit');
  }


  /** Genre / decade / content rating selects and an "Under 2 h" chip for the current library. */
  /** Where an item shows: its place, or the Filters popup when this screen puts every filter there. */
  _placeOf(h) { return FILTER_IDS.has(h.id) && cfg(this._c, 'filters_mode') === 'popover' ? 'popover' : h.section; }
  /** The items in the Filters popup, in list order. */
  _popItems() { return headerLayout(this._c, this._c._screen).filter((h) => !h.hidden && this._placeOf(h) === 'popover'); }
  /** This library's filter values (genres, decades, ratings, type); fetched once, then the header redraws. */
  _filterData() {
    const tv = this._tv(), lib = this._libKey();
    if (!tv || !lib) return null;
    const key = `filters:${tv.id}:${lib}`, f = peek(key);
    if (!f) cached(this._hass, key, REFRESH_MS * 10, () => ws(this._hass, 'filters', { tv: tv.id, library: lib }))
      .then(() => { this._renderTop(); if (this._root.querySelector('.plc-fpanel')) this._filtersPopover(); }).catch(() => {});
    return f || null;
  }
  /** One filter, as placed: a chip that opens a menu (default), a dropdown, or buttons. inPopup: the popup's row has its own label. */
  _fpiece(id, style, inPopup = false) {
    const v = this._v, chip = (on, text) => `<button class="plc-chip plc-menuchip plc-fchip${on ? ' on' : ''}" data-fmenu="${id}">${text}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`;
    const named = (value) => (inPopup ? `<span class="plc-menuchip-n">${esc(value)}</span>` : `<span class="plc-fchip-l">${FLABEL[id]}</span><span class="plc-menuchip-n">${esc(value)}</span>`);
    if (id === 'watched') {
      if (style === 'chip') return chip(v.unwatched, named(v.unwatched ? 'Unwatched' : 'All'));
      return `<span class="plc-fbtns"><button class="plc-chip${!v.unwatched ? ' on' : ''}" data-unw="0">All</button><button class="plc-chip${v.unwatched ? ' on' : ''}" data-unw="1">Unwatched</button></span>`;
    }
    if (id === 'sort') {
      if (style === 'dropdown') return `<select class="plc-select" data-sort>${SORT_OPTS.map(([k, n]) => `<option value="${k}"${v.sort === k ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
      return chip(v.sort && v.sort !== 'title', named((SORT_OPTS.find(([k]) => k === v.sort) || SORT_OPTS[0])[1]));
    }
    const f = this._filterData();
    if (!f) return '';
    if (id === 'length') return f.type === 'movie' ? `<button class="plc-chip${v.short ? ' on' : ''}" data-short>Under 2 h</button>` : '';
    const list = { genre: f.genres, decade: f.decades, rating: f.content_ratings }[id];
    if (!list?.length) return '';
    if (style === 'dropdown') return `<select class="plc-select" data-filter="${id}"><option value="">${inPopup ? `Any ${FLABEL[id].toLowerCase()}` : FLABEL[id]}</option>${
      list.map((o) => `<option value="${esc(o.value)}"${String(v[id] ?? '') === String(o.value) ? ' selected' : ''}>${esc(o.title)}</option>`).join('')}</select>`;
    const cur = list.find((o) => String(o.value) === String(v[id] ?? ''));
    return chip(!!cur, cur ? named(cur.title) : (inPopup ? named(`Any ${FLABEL[id].toLowerCase()}`) : `<span class="plc-menuchip-n">${FLABEL[id]}</span>`));
  }
  /** The menu for a filter chip. */
  _fMenu(anchor, id) {
    const v = this._v, fromActive = anchor.hasAttribute('data-active');
    const remove = (attr) => (fromActive ? [{ icon: 'mdi:filter-remove-outline', label: 'Remove filter', attr }] : []);
    if (id === 'length') {
      this._menu(anchor, 'Length', [{ icon: 'mdi:timer-outline', label: 'Under 2 h', on: !!v.short, attr: 'data-fset="length:1"' }, { icon: 'mdi:filter-off-outline', label: 'Any length', on: !v.short, attr: 'data-fset="length:"' }]);
      return;
    }
    if (id === 'sort') { this._menu(anchor, 'Sort by', [...SORT_OPTS.map(([k, n]) => ({ icon: 'mdi:sort', label: n, on: v.sort === k, attr: `data-fset="sort:${k}"` })), ...remove('data-fset="sort:title"')]); return; }
    if (id === 'watched') {
      this._menu(anchor, 'Show', [{ icon: 'mdi:filter-off-outline', label: 'All', on: !v.unwatched, attr: 'data-fset="watched:0"' },
        { icon: 'mdi:eye-off-outline', label: 'Unwatched', on: !!v.unwatched, attr: 'data-fset="watched:1"' }]);
      return;
    }
    const f = this._filterData() || {}, list = { genre: f.genres, decade: f.decades, rating: f.content_ratings }[id] || [];
    const icon = { genre: 'mdi:drama-masks', decade: 'mdi:calendar-range', rating: 'mdi:shield-account-outline' }[id];
    this._menu(anchor, FLABEL[id], [...(fromActive ? remove(`data-fset="${id}:"`) : [{ icon: 'mdi:filter-off-outline', label: `Any ${FLABEL[id].toLowerCase()}`, on: !v[id], attr: `data-fset="${id}:"` }]),
      ...list.map((o) => ({ icon, label: o.title, on: String(v[id] ?? '') === String(o.value), attr: `data-fset="${id}:${esc(o.value)}"` }))]);
  }

  /** Recent searches under the search box while it is focused and empty. */
  _showRecent() {
    const top = this._root.querySelector('.plc-top');
    top?.querySelector('.plc-recent')?.remove();
    if (!cfg(this._c, 'recent_searches') || this._v.query || !top) return;
    const list = recentSearches();
    if (!list.length) return;
    top.insertAdjacentHTML('beforeend', `<div class="plc-recent"><span class="plc-recent-h">Recent</span>${list.map((q) => `<button class="plc-chip" data-recent="${esc(q)}"><ha-icon icon="mdi:history"></ha-icon>${esc(q)}</button>`).join('')}
      <button class="plc-chip plc-recent-clear" data-recentclear>Clear</button></div>`);
  }

  /** Active-filter chips (optional): one removable chip per filter in use. */
  _chipsHtml() {
    const v = this._v;
    if (v.tab === 'home' || v.tab === 'calendar') return '';
    const sortNames = { added: 'Recently added', released: 'Release date', year: 'Year', rating: 'Rating', viewed: 'Last watched' };
    const f = peek(`filters:${this._tv()?.id}:${this._libKey()}`) || {};
    const name = (list, val) => (list || []).find((o) => String(o.value) === String(val))?.title || val;
    const watchedShown = headerLayout(this._c, this._c._screen).some((h) => h.id === 'watched' && !h.hidden);
    const chips = [(v.unwatched || watchedShown) && ['watched', v.unwatched ? 'Unwatched' : 'All', !!v.unwatched], v.genre && ['genre', name(f.genres, v.genre), true],
      v.decade && ['decade', name(f.decades, v.decade), true], v.rating && ['rating', name(f.content_ratings, v.rating), true], v.short && ['length', 'Under 2 h', true],
      v.sort && v.sort !== 'title' && ['sort', sortNames[v.sort], true]].filter(Boolean);
    return chips.length ? `<div class="plc-achips">${chips.map(([k, n, on]) => `<button class="plc-chip plc-menuchip${on ? ' on' : ''}" data-fmenu="${k}" data-active>${esc(n)}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`).join('')}</div>` : '';
  }

  /** Up to three rows of left / middle / right groups; a row with nothing to show is left out. */
  _headerHtml(section, pieces, playerShown) {
    const rows = [1, 2, 3].map((row) => {
      const groups = { left: [], center: [], right: [] };
      for (const h of headerLayout(this._c, this._c._screen)) {
        const placed = this._placeOf(h), sec = placed === 'player' && !playerShown ? 'library' : placed;
        if (h.hidden || sec !== section || h.row !== row || !pieces[h.id]) continue;
        groups[h.align].push(pieces[h.id]);
      }
      if (!groups.left.length && !groups.center.length && !groups.right.length) return '';
      return `<div class="plc-hrow" data-hrow="${row}"><div class="plc-hl">${groups.left.join('')}</div><div class="plc-hc">${groups.center.join('')}</div><div class="plc-hr">${groups.right.join('')}</div></div>`;
    });
    return rows.join('');
  }

  _renderTop() {
    this._saveView();
    this._closeMenu();
    const pieces = this._headerPieces();
    const playerShown = this._panelVisible();
    const hm = cfg(this._c, 'header_mode'), searchIcon = cfg(this._c, 'search_mode') === 'icon';
    const searchFoot = headerLayout(this._c, this._c._screen).some((h) => h.id === 'search' && h.section === 'footer' && !h.hidden);
    const searching = searchIcon && (this._v.searchOpen || this._v.query);
    const foot = searchFoot && searching ? `<div class="plc-hrow plc-sbar">${pieces.search}</div>` : this._headerHtml('footer', pieces, playerShown);
    const lk = layoutKeyFor(this._raw || this._c, this._c._screen), lay = lk.startsWith('lay:') ? this._c.layouts?.[lk.slice(4)] : null;
    this._root.classList.toggle('onerow', lk === 'one_row' || (this._phone && !!lay));
    this._root.classList.toggle('bnav', !!foot && !!cfg(this._c, 'footer_sticky'));
    this._root.classList.toggle('stickyhdr', !!cfg(this._c, 'hide_on_scroll'));
    this._root.classList.toggle('fullmotion', !!cfg(this._c, 'full_motion'));
    const top = this._root.querySelector('.plc-top');
    top.innerHTML = searching && !searchFoot
      ? `<div class="plc-hrow plc-sbar">${pieces.search}</div>`
      : this._headerHtml('library', pieces, playerShown);
    const cv = this._conf?.card_version;
    if (cv && cv !== BUILD_NUMBER) {
      // Home Assistant has a newer card (an update without a restart): reload once to load it (asking for the config
      // just now pointed the Dashboard resource at the new file); the note below stays if it is still old after that
      try {
        const k = `plc-reloaded:${cv}`;
        if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); setTimeout(() => { try { location.reload(); } catch { /* */ } }, 300); }
      } catch { /* no sessionStorage: the note's Reload button */ }
    }
    const notes = [
      this._cfgErr ? `<div class="plc-note err"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span>Part of this card's settings couldn't be read: ${esc(this._cfgErr)}. Open the editor and save again.</span></div>` : '',
      cv && cv !== BUILD_NUMBER ? `<div class="plc-note"><ha-icon icon="mdi:update"></ha-icon><span>This device is running an older copy of the card (${esc(BUILD_NUMBER)}; Home Assistant has ${esc(cv)}).</span>
        <button class="plc-btn" data-reload>Reload</button></div>` : ''];
    if (notes.some(Boolean)) top.insertAdjacentHTML('afterbegin', notes.join(''));
    const html = foot ? `<footer class="plc-footer${cfg(this._c, 'footer_sticky') ? ' sticky' : ''}">${foot}</footer>` : '';
    const bn = this._root.querySelector('.plc-bnav-slot'), pb = this._portal?.querySelector('.plc-bnav-slot');
    if (pb && foot) { pb.innerHTML = html; if (bn) bn.innerHTML = ''; } else { if (pb) pb.innerHTML = ''; if (bn) bn.innerHTML = html; }
    this._root.classList.toggle('tabx', !!this._v.tabx);
    this._bnavFit();
    const ph = this._root.querySelector('.plc-phead');
    if (ph) ph.innerHTML = this._headerHtml('player', pieces, playerShown);
  }

  /** Phones: the bottom bar is fixed to the bottom of the screen, over the card's width. (Sticky only works where no
   *  part of the dashboard around the card clips it; fixed always does.) Never in the editor's preview. */
  _bnavFit() {
    const r = this._root, f = r?.querySelector('.plc-footer.sticky') || this._portal?.querySelector('.plc-footer.sticky');
    const fix = !!f && !!this._phone && !this._inPreview?.();
    r?.classList.toggle('bnavfix', fix);
    if (!fix) { if (this._portal) this._unportal(); return; }
    const z = Math.max(0.5, Math.min(2, (Number(cfg(this._c, 'scale')) || 100) / 100));   // the card's zoom scales these too
    const W = (typeof window !== 'undefined' && window.innerWidth) || 0, b = this.getBoundingClientRect?.();
    if (W && isPhoneDevice()) { r.style.setProperty('--plc-bnav-l', '0px'); r.style.setProperty('--plc-bnav-w', `${Math.round(W / z)}px`); }   // a phone: edge to edge
    else if (b && b.width) { r.style.setProperty('--plc-bnav-l', `${Math.round(b.left / z)}px`); r.style.setProperty('--plc-bnav-w', `${Math.round(b.width / z)}px`); }   // a narrow card on a big screen: the card's width
    r.style.setProperty('--plc-bnav-h', `${Math.round(f.offsetHeight || 64)}px`);
    if (this._portal) { this._portalSync(); return; }
    // Home Assistant's sections (container queries) make an element around the card the box that "fixed" is fixed to,
    // so the bar would scroll with the page: then it moves to the page itself (a "portal" on document.body).
    const fb = f.getBoundingClientRect?.(), vh = window.innerHeight || 0;
    if (fb && fb.height > 0 && vh && Math.abs(fb.bottom - vh) > 2) { this._toPortal(); this._renderTop(); }
  }
  /** The card's full-screen overlays (full Now playing, a phone's details page, the Remote, sheets, the power-on
   *  question) are position: fixed; inset: 0. Where the dashboard makes a wrapper around the card the box that "fixed"
   *  is fixed to, they take that wrapper's size and place (taller than the screen, scrolling with the page). Then
   *  each is given the screen's own place and size, and kept there while the page scrolls or turns. */
  _fitOverlays() {
    if (!this._root || typeof window === 'undefined') return;
    const vw = window.innerWidth || 0, vh = window.innerHeight || 0;
    if (!vw || !vh) return;
    let any = false;
    for (const el of this._root.querySelectorAll(FULL_OVERLAYS)) {
      if (getComputedStyle(el).position !== 'fixed' || !el.offsetWidth) continue;
      any = true;
      // the part of the screen it can use: not under Home Assistant's own header or sidebar (they stay on top of the
      // dashboard). Found when the overlay opens and when the window changes size.
      const key = `${vw}x${vh}`;
      if (this._fitKey !== key || this._fitEl !== el) {
        fitPlace(el, 0, 0, vw, vh);
        this._fitBox = visibleBox(el, vw, vh);
        this._fitKey = key; this._fitEl = el;
      }
      const b = this._fitBox || { top: 0, left: 0, right: vw, bottom: vh };
      fitPlace(el, b.top, b.left, b.right - b.left, b.bottom - b.top);
    }
    if (any && !this._fitOn) {
      this._fitOn = () => { if (!this._fitRaf) this._fitRaf = requestAnimationFrame(() => { this._fitRaf = null; this._fitOverlays(); }); };
      window.addEventListener('scroll', this._fitOn, true); window.addEventListener('resize', this._fitOn);
    } else if (!any && this._fitOn) this._fitOff();
    if (!any) this._fitEl = null;   // the next one to open measures again (the sidebar may have opened or closed)
  }
  _fitOff() {
    if (!this._fitOn) return;
    window.removeEventListener('scroll', this._fitOn, true); window.removeEventListener('resize', this._fitOn); this._fitOn = null;
  }
  _fitWatch() {
    if (this._fitMo || typeof MutationObserver === 'undefined' || !this._root) return;
    const soon = () => { if (!this._fitRaf) this._fitRaf = (globalThis.requestAnimationFrame || setTimeout)(() => { this._fitRaf = null; this._fitOverlays(); }); };
    this._fitMo = new MutationObserver(soon);
    this._fitMo.observe(this._root, { childList: true, subtree: true });
  }

  /** The bottom bar on document.body: its own copy of the card's styles and classes; its clicks go to the card. */
  _toPortal() {
    if (this._portal || typeof document === 'undefined') return;
    const p = document.createElement('div');
    p.className = 'plc-portal';
    p.innerHTML = `<style>${CARD_CSS}</style><div class="plc"><div class="plc-bnav-slot"></div></div>`;
    document.body.appendChild(p);
    this._portal = p;
    p.addEventListener('click', (e) => this._onClick(e));
    p.addEventListener('input', (e) => this._onInput(e));
    p.addEventListener('change', (e) => this._onChange(e));
    p.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this._root.querySelector('.plc-menu')) this._closeMenu();
      if (e.key === 'Enter' && e.target.matches?.('[data-search]')) addRecent(e.target.value);
    });
    // our own full-screen pages (details, Now playing, the Remote, sheets) cover the bar as they cover the card
    this._portalMo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => this._portalSync());
    if (this._portalMo) for (const sel of ['.plc-detail-slot', '.plc-sheet-slot', '.plc-npfull-slot', '.plc-remote-slot']) {
      const n = this._root.querySelector(sel); if (n) this._portalMo.observe(n, { childList: true });
    }
  }
  _portalSync() {
    const p = this._portal, inner = p?.querySelector('.plc');
    if (!inner) return;
    inner.className = this._root.className;
    inner.setAttribute('style', this._root.getAttribute('style') || '');
    for (const k of ['--plc-bnav-l', '--plc-bnav-w', '--plc-bnav-h']) inner.style.setProperty(k, this._root.style.getPropertyValue(k));
    const cs = getComputedStyle(this._root);
    inner.style.fontFamily = cs.fontFamily; inner.style.color = cs.color;
    const covered = ['.plc-detail-slot .plc-detail', '.plc-sheet-slot > *', '.plc-npfull-slot > *', '.plc-remote-slot > *'].some((q) => this._root.querySelector(q));
    p.hidden = covered;
  }
  _unportal() {
    this._portalMo?.disconnect(); this._portalMo = null;
    this._portal?.remove(); this._portal = null;
  }

  _panelVisible(np = nowPlaying(this._hass, this._tv())) {
    if (this._npMode() === 'panel' && !this._phone && np && this._v.npForce === np.tv?.id) return true;   // opened from the TV's icon
    return this._npMode() === 'panel' && !this._phone && !!np && (np.live || !!this._resumeFor(np.tv)) && this._v.npHidden !== `${np.tv?.id}|${np.title}`
      && (!!cfg(this._c, 'np_auto_open') || this._v.npOpen === np.tv?.id);   // opened by hand (Watching now, Play) unless set to open by itself
  }


  // ---- tiles

  _tile(it, listId, i, { fanart = false, fade = false, lines = null, look = null, st = null } = {}) {
    const art = fanart ? (it.art || it.poster) : (it.poster || it.art);
    const ln = lines || [it.show || it.title, it.type === 'episode' ? `S${it.season} · E${it.episode} · ${it.title}` : (it.year || '')];
    const text = look?.fields ? rowFieldsHtml(look, rowVals(it, this._c))
      : `<div class="plc-t">${esc(ln[0])}</div>${ln.slice(1).map((l, n) => (hasText(l) ? `<div class="plc-s l${n + 1}">${esc(l)}</div>` : '')).join('')}`;
    const sel = this._v.detail && this._v.detail.list === listId && this._v.detail.i === i ? ' sel' : '';
    const flag = st ? flagsHtml(it, st, `${listId}|${i}`, 'tile') : it.flag && cfg(this._c, 'flag') ? '<span class="plc-badge">New</span>' : '';
    const watched = it.watched ? '<span class="plc-watched" title="Watched"><ha-icon icon="mdi:check"></ha-icon></span>' : '';
    const prog = it.progress ? `<div class="plc-prog"><div style="width:${Math.min(100, Number(it.progress))}%"></div></div>` : '';
    const qp = it.key && ['movie', 'episode', 'show'].includes(it.type) ? `<span class="plc-play" data-qplay="${esc(listId)}|${i}" role="button" title="Play"><ha-icon icon="mdi:play"></ha-icon></span>` : '';
    const ttype = `<ha-icon class="plc-ttype" icon="mdi:${it.type === 'movie' ? 'movie-open' : 'television-classic'}"></ha-icon>`;
    const bg = art ? (fade && fanart ? '' : lazyBg(art)) : '';
    const fadeImg = fade && fanart && art ? `<span class="plc-fadeimg"${lazyBg(art)}></span>` : '';
    const shade = fanart && !fade ? '<span class="plc-fanshade"></span>' : '';
    return `<button class="plc-tile${sel}" data-open="${esc(listId)}|${i}"><div class="plc-poster${fade && fanart ? ' fade' : ''}"${bg}>${fadeImg}${shade}${art ? '' : esc(it.title)}${flag}${watched}${ttype}${qp}${prog}${fanart ? `<div class="plc-fan-text">${text}</div>` : ''}</div>${fanart ? '' : text}</button>`;
  }

  /** One title in the list view: small poster, title, year · length · rating, two lines of summary, play button. */
  _lrow(it, listId, i) {
    const meta = [it.year, it.content_rating, it.duration ? fmtTime(it.duration) : '', it.rating ? `★ ${Number(it.rating).toFixed(1)}` : '',
      it.type === 'show' && it.episodes ? `${it.episodes} episodes` : ''].filter(Boolean).join(' · ');
    const sel = this._v.detail && this._v.detail.list === listId && this._v.detail.i === i ? ' sel' : '';
    const qp = it.key && ['movie', 'episode', 'show'].includes(it.type) ? `<span class="plc-play" data-qplay="${esc(listId)}|${i}" role="button" title="Play"><ha-icon icon="mdi:play"></ha-icon></span>` : '';
    return `<button class="plc-lrow${sel}" data-open="${esc(listId)}|${i}"><div class="plc-lrow-img"${lazyBg(it.poster)}>${
      it.watched ? '<span class="plc-watched" title="Watched"><ha-icon icon="mdi:check"></ha-icon></span>' : ''}${it.progress ? `<div class="plc-prog"><div style="width:${Math.min(100, Number(it.progress))}%"></div></div>` : ''}</div>
      <div class="plc-lrow-txt"><div class="plc-t">${esc(it.show || it.title)}</div>${meta ? `<div class="plc-s">${esc(meta)}</div>` : ''}${it.summary ? `<div class="plc-lrow-sum">${esc(it.summary)}</div>` : ''}</div>${qp}</button>`;
  }

  // ---- main

  _renderMain() {
    const main = this._root.querySelector('.plc-main');
    this._io?.disconnect();
    if (this._err) { main.innerHTML = `<div class="plc-msg err">${esc(this._err)}</div>`; return; }
    if (!this._conf) { main.innerHTML = '<div class="plc-msg">Loading…</div>'; return; }
    if (!this._tvs().length) { main.innerHTML = '<div class="plc-msg">No TVs yet: add them in Plex Center\'s options (Settings → Devices & services → Plex Center → Configure).</div>'; return; }
    this._root.classList.toggle('homelay', this._v.tab === 'home');
    if (this._v.tab !== 'home') { main.classList.remove('lay'); ['--plc-mt', '--plc-rgap', '--plc-mb'].forEach((k) => main.style.removeProperty(k)); }
    if (this._v.tab === 'home') this._renderHome(main); else if (this._v.tab === 'calendar') this._renderCalendar(main); else this._renderLibrary(main);
    if (this._built) this._renderNP();
  }

  /** Items of a section narrowed to its Movies / TV choice (chips override the setting). */
  /** Which kinds a section shows now: its setting, toggled by its Movies / TV chips. */
  _kinds(id) {
    const k = secStyle(this._c, id).kind;
    return this._v.secKind?.[id] || { movie: k !== 'show', show: k !== 'movie' };
  }
  _byKind(id, items) {
    const k = this._kinds(id);
    return items.filter((it) => (it.type === 'movie' ? k.movie : ['episode', 'show', 'season'].includes(it.type) ? k.show : k.movie && k.show));
  }

  /** Watch the rows with a height master: whenever a section changes size, size the others to match it. */
  _watchRows(main) {
    this._rowRO?.disconnect();
    if (typeof ResizeObserver !== 'function') return;
    this._rowRO = new ResizeObserver(() => {
      if (this._mrq) return;
      this._mrq = (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : setTimeout)(() => { this._mrq = null; this._matchRows(); });
    });
    main.querySelectorAll('.plc-crow[data-master] > .plc-sec').forEach((x) => this._rowRO.observe(x));
    this._rowRO.observe(main);
    if (!this._onWinResize && typeof window !== 'undefined') {
      this._onWinResize = () => { if (this._root?.querySelector?.('.plc-crow[data-master]')) this._matchRows(); };
      window.addEventListener('resize', this._onWinResize);
    }
  }
  /** Fill the screen height: the rows with a height master share what's left down to the bottom of the screen (or of
   *  the card, when it fits the screen and scrolls inside), each by its Row height (a share; 100 % = an equal one),
   *  between 160 and 500 px. Rows that can't shrink enough leave the page to scroll, as before. */
  _fillRows() {
    const main = this._root?.querySelector?.('.plc-main.lay');
    if (!main || !cfg(this._c, `home_fill_${this._c._screen}`) || typeof window === 'undefined') return;
    const rows = [...main.querySelectorAll(':scope > .plc-crow[data-master]')];
    if (!rows.length) return;
    const r = main.getBoundingClientRect(), cs = getComputedStyle(main);
    if (!r.height) return;
    const inner = /(auto|scroll)/.test(cs.overflowY) && main.scrollHeight > main.clientHeight + 1;   // the card fits the screen, Home scrolls inside
    const content = inner ? main.scrollHeight : r.height;
    const have = rows.reduce((a, x) => a + x.getBoundingClientRect().height, 0), other = content - have;
    // the page still scrolls after filling, and the rows could be shorter: something below the card (the dashboard's own
    // padding) we didn't count; remember it
    const docH = document.documentElement?.scrollHeight || 0;
    if (!inner && docH > window.innerHeight + 1) this._fillFix = Math.max(0, Math.min(200, Math.round(docH - (this.getBoundingClientRect().bottom + (window.scrollY || 0)))));
    const avail = inner ? main.clientHeight : window.innerHeight - (r.top + (window.scrollY || 0)) - Math.max(0, this.getBoundingClientRect().bottom - r.bottom) - (this._fillFix || 0);
    const shares = rows.map((x) => Number(x.dataset.share) || 1), sum = shares.reduce((a, b) => a + b, 0);
    const room = avail - other;
    rows.forEach((x, i) => {
      const h = Math.round(Math.max(160, Math.min(500, room * shares[i] / sum)));
      if (Math.abs(h - Number(x.dataset.h)) < 2) return;
      x.dataset.h = String(h); (this._rowH ||= {})[x.dataset.key] = h;
      for (const sec of x.querySelectorAll('.plc-sec[data-sec]')) {   // measure again from the new height
        const f = this._c._fit?.[sec.dataset.sec];
        if (!f) continue;
        f.tries = 0;
        if (f.kind === 'banner') { f.fs = undefined; f.lihm = `${h}px`; sec.style.setProperty('--plc-li-h', f.lihm); sec.style.setProperty('--plc-size', String(r4(Math.max(0.5, Math.min(1.5, h / 260))))); }
      }
    });
  }
  /** Make each matched section exactly the row's height, measured: a poster / fanart row by its picture height (the
   *  header and the text under the posters stay as they are), a banner by its height. Converges in a pass or two; capped. */
  /** A banner with a set height: if its text and buttons don't fit, scale them down until they do (from its Size). */
  _fitBanners() {
    for (const hero of this._root?.querySelectorAll?.('.plc-main .plc-hero.fixh') || []) {
      const info = hero.querySelector('.plc-hero-info'), sec = hero.closest('.plc-sec');
      if (!info || !sec) continue;
      const f = this._c._fit?.[sec.dataset.sec];
      if (hero.classList.contains('top')) {
        // picture on top: the text goes under it at the size that leaves the picture at least 55% of the banner
        const H = hero.clientHeight, img = hero.querySelector('.plc-hero-img');
        if (!H || !img) continue;
        const set = (v) => { sec.style.setProperty('--plc-size', String(v)); if (f) f.fs = v; };
        const fits = (v) => { set(v); return info.offsetHeight <= H * 0.45 && info.scrollWidth <= info.clientWidth + 1; };
        const bestT = () => {
          let lo = 0.45, hi = Math.min(1.8, Math.max(0.45, info.clientWidth / 260));
          if (fits(hi)) return hi;
          for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
          return lo;
        };
        hero.classList.remove('wide');
        let kt = bestT();
        if (kt < 1.3 && info.clientWidth >= 340) {   // wide: the buttons beside the title free a row for bigger text
          hero.classList.add('wide');
          const k2 = bestT();
          if (k2 > kt + 0.05) kt = k2; else hero.classList.remove('wide');
        }
        set(r4(kt));
        continue;
      }
      // picture on the left: the text as big as its side has room for (height and width), up to 1.8x
      const set = (v) => { sec.style.setProperty('--plc-size', String(v)); if (f) f.fs = v; };
      const fits = (v) => {   // nothing past the bottom, nor into the right-hand padding
        set(v);
        if (info.scrollHeight > info.clientHeight + 1 || info.scrollWidth > info.clientWidth + 1) return false;
        const edge = info.getBoundingClientRect().right - (parseFloat(getComputedStyle(info).paddingRight) || 0) + 1;
        return ![...info.querySelectorAll('.plc-btn, .plc-pager > *, .plc-big')].some((e) => e.getBoundingClientRect().right > edge);
      };
      const best = () => {
        let lo = 0.45, hi = 1.8;   // the fit checks the width too (labels, pager and chips wrap)
        if (fits(hi)) return hi;
        for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
        return lo;
      };
      if (!info.clientHeight) continue;
      hero.classList.remove('wide');
      let k = best();
      // short but wide text side: the buttons beside the title free a row or two for bigger text
      if (k < 1.3 && info.clientWidth >= 340) {
        hero.classList.add('wide');
        const k2 = best();
        if (k2 > k + 0.05) k = k2; else hero.classList.remove('wide');
      }
      set(r4(k));
    }
  }
  _matchRows() {
    this._fillRows();
    for (const row of this._root?.querySelectorAll?.('.plc-crow[data-master]') || []) {
      const H = Number(row.dataset.h);
      if (!H) continue;
      for (const sec of row.querySelectorAll('.plc-sec[data-sec]')) {
        const f = this._c._fit?.[sec.dataset.sec];
        if (!f?.follow || (f.tries = (f.tries || 0) + 1) > 8) continue;
        const sh = sec.getBoundingClientRect().height;
        if (!sh || Math.abs(sh - H) < 1.5) continue;
        if (f.kind === 'banner') {
          f.fs = undefined; f.lihm = `${Math.round(H)}px`; sec.style.setProperty('--plc-li-h', f.lihm); sec.style.setProperty('--plc-size', String(r4(Math.max(0.5, Math.min(1.5, H / 260)))));
        } else if (f.kind === 'tile') {
          const tiles = [...sec.querySelectorAll('.plc-row > .plc-tile')];
          if (!tiles.length) continue;
          if (f.tz === undefined && !sec.querySelector('.plc-row .plc-poster .plc-fan-text')) {
            // posters: the text under them takes at most 30% of the row (smaller text, then fewer lines), the picture the rest
            const below = Math.max(...tiles.map((t) => t.getBoundingClientRect().height - (t.querySelector('.plc-poster')?.getBoundingClientRect().height || 0)));
            const z = below > 0.3 * H ? Math.max(0.62, (0.3 * H) / below) : 1;
            f.tz = r4(z); f.tight = below * z > 0.36 * H;
            sec.style.setProperty('--plc-tz', String(f.tz)); sec.classList.toggle('tight', f.tight);
          }
          const ih = sec.querySelector('.plc-row .plc-poster')?.getBoundingClientRect().height;
          if (!ih) continue;
          const nh = Math.max(40, ih + H - sec.getBoundingClientRect().height);
          f.thm = `${Math.round(nh)}px`; sec.style.setProperty('--plc-th', f.thm);
          f.twm = `${Math.round(Math.min(nh * f.a, f.maxw || 1e9) * 10) / 10}px`; sec.style.setProperty('--plc-tw', f.twm);
          // the posters got narrower (or wider): a page (Cycle Fade or off) shows as many as now fit across
          const body = sec.querySelector('.plc-sec-body.limit'), rw = body?.querySelector('.plc-row')?.clientWidth, args = this._fillArgs?.[sec.dataset.sec];
          const n = rw ? Math.max(1, Math.floor((rw + 12) / (parseFloat(f.twm) + 12) + 0.02)) : 0;
          if (n && args && n !== f.show) { f.show = n; this._fill(sec.dataset.sec, sec, ...args); }
        }
      }
    }
    this._fitBanners();
  }

  _renderHome(main) {
    const parts = [], fit = {}, sc = this._c._screen, fillOn = !!cfg(this._c, `home_fill_${sc}`);
    this._c._fit = undefined;
    main.classList.add('lay');   // Content Layout spacing (Home only)
    main.style.setProperty('--plc-mt', `${Number(cfg(this._c, `home_mt_${sc}`)) || 0}px`);
    main.style.setProperty('--plc-rgap', `${Number(cfg(this._c, `home_rgap_${sc}`)) || 0}px`);
    main.style.setProperty('--plc-mb', `${Number(cfg(this._c, `home_mb_${sc}`)) || 0}px`);
    const W = main.clientWidth || this._root?.querySelector?.('.plc')?.clientWidth || 1200;
    const box = (id, w, fol) => (id === 'cards' ? `<div class="plc-cards"${w ? ` style="--plc-secw:${w}%"` : ''}></div>` : `<div class="plc-sec" data-sec="${esc(id)}"${fol ? ' data-follow' : ''}${w ? ` style="--plc-secw:${w}%"` : ''}></div>`);
    for (const r of homeRows(this._c)) {
      const ids = r.ids.filter((id) => homeVisible(this._c, id) && !(id === 'watching' && !cfg(this._c, 'watching_home')));
      if (!ids.length) continue;
      if (ids.length === 1) { parts.push(box(ids[0])); continue; }   // alone in its row: the whole width, as always
      const f = rowFit(this._c, ids, r, W, fillOn ? this._rowH?.[`${ids.join(',')}`] : 0); Object.assign(fit, f.ids);
      parts.push(`<div class="plc-crow${f.master ? ' match' : ''}"${f.master ? ` data-master="${esc(f.master)}" data-h="${f.h}" data-share="${f.share}" data-key="${esc(ids.join(','))}"` : ''} style="${f.style}">${ids.map((id) => box(id, f.ids[id].secw, f.ids[id].follow)).join('')}</div>`);
    }
    this._c._fit = fit;
    if (this._v.query) setTimeout(() => this._homeSearch(), 0);
    main.innerHTML = parts.join('') || '<div class="plc-msg">Nothing on the Home tab. Turn sections on in the card editor, or pick a library above.</div>';
    this._watchRows(main);
    this._paintWatching();
    this._paintUpcoming();
    this._paintPlexHubs();
    this._renderExtraCards();
    const tv = this._tv();
    const pct = Math.min(100, Math.max(50, Number(cfg(this._c, 'watched_pct')) || 95));
    const key = `hubs:${tv.id}:${pct}`;
    const recentIds = homeOrder(this._c).filter((id) => secType(this._c, id) === 'recent' && homeVisible(this._c, id) && !secStyle(this._c, id).s.source);
    homeOrder(this._c).filter((id) => secType(this._c, id) === 'recent' && homeVisible(this._c, id) && secStyle(this._c, id).s.source).forEach((id) => this._paintRecent(id));
    const paint = (h) => {
      const c = main.querySelector('[data-sec="continue"]');
      this._lists.set('continue', h.continue || []); (this._full ||= {}).continue = h.continue || [];
      if (c) { if (h.continue?.length) this._paintContinue(c, h.continue); else c.remove(); }
      const nx = main.querySelector('[data-sec="next"]'), next = h.next || [];
      this._lists.set('next', next); (this._full ||= {}).next = next;
      if (nx) {
        const st = secStyle(this._c, 'next');
        next.forEach((x) => { x.lines = umcLines(plexAsUmc(x), PLEX_LINE_DEFAULTS, this._c); });   // the same Row text as Recently Added
        if (!next.length) nx.remove();
        else sig(nx, JSON.stringify([JSON.stringify(st.s), st.auto, this._c._screen, JSON.stringify(lookOwn(this._c, 'next')), this._v.secOpen?.next, next.map((x) => [x.key, x.watched])]),
          () => this._fill('next', nx, 'Next Episode', next.length, next.slice(0, st.max), 'next'));
      }
      this._recent = h.recent || [];
      for (const id of recentIds) this._paintRecent(id);
      this._paintUpcoming();   // drop what just turned out to be in Plex
    };
    if (peek(key)) paint(peek(key));
    if (homeVisible(this._c, 'continue') || homeVisible(this._c, 'next') || recentIds.length) {
      const size = Math.min(100, Math.max(Number(cfg(this._c, 'max')) || 12, ...recentIds.map((id) => secStyle(this._c, id).max * (secStyle(this._c, id).kind === 'both' ? 1 : 3))));
      // an integration not restarted since the update doesn't know watched_pct yet: ask without it
      cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'hubs', { tv: tv.id, size, watched_pct: pct })
        .catch((e) => { if (/watched_pct/.test(e?.message || '')) return ws(this._hass, 'hubs', { tv: tv.id, size }); throw e; }))
        .then((h) => { if (main.isConnected && this._v.tab === 'home' && this._tv()?.id === tv.id) paint(h); })
        .catch((e) => { const c = main.querySelector('[data-sec="continue"]'); if (c) c.innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; });
    }
  }

  _paintRecent(id) {
    const r = this._root.querySelector(`[data-sec="${id}"]`);
    if (!r) return;
    const st = secStyle(this._c, id);
    if (st.s.source && /^sensor\./.test(st.s.source)) {   // a Recently Added sensor (Coming Soon's "arr" isn't one)
      const mine = this._byKind(id, this._sensorItems(this._sensorKinds([st.s.source])));
      if (!this._hass.states[st.s.source]) { r.innerHTML = `<div class="plc-msg err">${esc(st.s.source)} not found.</div>`; return; }
      const items = mine.slice(0, st.max);
      this._lists.set(id, items); (this._full ||= {})[id] = mine;
      sig(r, JSON.stringify([JSON.stringify(st.s), cfg(this._c, 'image_style'), this._v.secOpen?.[id], JSON.stringify(this._kinds(id)), items.map((x) => [x.title, x.poster, x.lines])]),
        () => { this._fill(id, r, SEC_TYPE_TITLE.recent, mine.length, items, id); });
      return;
    }
    if (!this._recent) return;
    const all = this._recent.map((it) => ({ ...it, flag: !it.watched, lines: umcLines(plexAsUmc(it), PLEX_LINE_DEFAULTS, this._c) }));
    const mine = this._byKind(id, all);
    if (!this._recent.length) { r.remove(); return; }
    const items = mine.slice(0, st.max);
    this._lists.set(id, items); (this._full ||= {})[id] = mine;   // View all: a popup of all of them, like the other sections
    sig(r, JSON.stringify([JSON.stringify(st.s), cfg(this._c, 'image_style'), this._v.secOpen?.[id], JSON.stringify(this._kinds(id)), items.map((x) => [x.key, x.title, x.watched])]),
      () => this._fill(id, r, SEC_TYPE_TITLE.recent, mine.length, items, id));
  }

  /** Plex rows: Plex's own hubs ("Because you watched…", "Top rated", …) for the TV's user. */
  _paintPlexHubs() {
    const tv = this._tv();
    for (const id of homeOrder(this._c).filter((x) => secType(this._c, x) === 'plexhub' && homeVisible(this._c, x))) {
      const sec = this._root.querySelector(`[data-sec="${id}"]`);
      if (!sec) continue;
      const st = secStyle(this._c, id);
      if (!st.s.hub) { sec.innerHTML = '<div class="plc-msg">Pick a Plex row for this section in the card editor.</div>'; continue; }
      const key = `phub:${tv.id}:${st.s.library || ''}:${st.s.hub}:${st.total}`;
      const paint = (res) => {
        if (!sec.isConnected) return;
        if (!res?.items?.length) { sec.remove(); return; }
        const mine = this._byKind(id, res.items.map((it) => ({ ...it, flag: !it.watched, lines: umcLines(plexAsUmc(it), PLEX_LINE_DEFAULTS, this._c) })));
        this._lists.set(id, mine);
        sig(sec, JSON.stringify([JSON.stringify(st.s), cfg(this._c, 'image_style'), this._v.secOpen?.[id], JSON.stringify(this._kinds(id)), mine.map((x) => [x.key, x.watched])]),
          () => this._fill(id, sec, res.title || SEC_TYPE_TITLE.plexhub, mine.length, mine, id));
      };
      if (peek(key)) paint(peek(key));
      cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'plex_hubs', { tv: tv.id, hub: st.s.hub, size: st.total, ...(st.s.library ? { library: st.s.library } : {}) }))
        .then(paint).catch((e) => { if (sec.isConnected) sec.innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; });
    }
  }

  /** Coming Soon sections: the Radarr / Sonarr (upcoming-media) sensors, merged and sorted by date. */
  /** Items of upcoming-media sensors as card items (Plex ones carry their key, so they play). */
  _sensorItems(sensors) {
    const pool = [];
    for (const sns of sensors) {
      const { defaults, items } = umcItems(this._hass.states[sns.id]);
      for (const it of items) {
        const type = sns.kind === 'movie' ? 'movie' : sns.kind === 'show' ? 'episode' : (it.episode || it.number ? 'episode' : 'movie');
        const dl = deepLinkKey(it.deep_link);
        pool.push({ title: it.title, poster: it.poster || it.fanart || '', art: it.fanart || it.poster || '', flag: !!it.flag, key: dl?.key || null,
          type, trailer: it.trailer || null, umc: it, airdate: it.airdate || '', lines: umcLines(it, defaults, this._c) });
      }
    }
    return pool;
  }

  /** Keys of what is already in Plex (Recently Added, Continue watching, Next Episode): movies by title, episodes by show + SxE. */
  _plexKeys() {
    const low = (x) => String(x || '').trim().toLowerCase(), out = new Set();
    for (const it of [...(this._recent || []), ...(this._lists.get('continue') || []), ...(this._lists.get('next') || [])]) {
      if (it.type === 'movie') out.add(`mv:${low(it.title)}`);
      else if (it.type === 'episode' && it.season != null) out.add(`ep:${low(it.show)}:${Number(it.season)}:${Number(it.episode)}`);
    }
    return out;
  }
  /** A Coming Soon item that is already in Plex. */
  _alreadyIn(keys, { type, title, season, episode, number }) {
    const low = (x) => String(x || '').trim().toLowerCase();
    if (type === 'movie') return keys.has(`mv:${low(title)}`);
    const m = /S(\d+)\s*E(\d+)/i.exec(String(number || '')) || /(\d+)x(\d+)/.exec(String(number || ''));
    const sn = season ?? (m ? Number(m[1]) : null), en = episode ?? (m ? Number(m[2]) : null);
    return sn != null && en != null && keys.has(`ep:${low(title)}:${Number(sn)}:${Number(en)}`);
  }

  _sensorKinds(ids) {
    const auto = upcomingSensors(this._hass, { upcoming_sensors: ids });
    return ids.map((id) => auto.find((x) => x.id === id) || { id, kind: 'both' });
  }

  _paintUpcoming() {
    const ids = homeOrder(this._c).filter((id) => secType(this._c, id) === 'upcoming' && homeVisible(this._c, id));
    for (const id of ids) {
      const sec = this._root.querySelector(`[data-sec="${id}"]`);
      if (!sec) continue;
      const st = secStyle(this._c, id);
      const sensors = st.s.sensors?.length ? this._sensorKinds(st.s.sensors) : upcomingSensors(this._hass, this._conf);
      const arrOk = Object.values(this._conf?.arr || {}).some(Boolean);
      if (arrOk && (st.s.source === 'arr' || !sensors.length)) { this._paintUpcomingArr(id, sec, st); continue; }
      if (!sensors.length) { sec.remove(); continue; }
      const have = this._plexKeys();   // already in Plex (linked, or in Recently Added / Continue / Next): not coming soon
      const pool = this._sensorItems(sensors).filter((x) => !x.key && !this._alreadyIn(have, { type: x.type, title: x.title, number: x.umc?.number }))
        .sort((a, b) => String(a.airdate).localeCompare(String(b.airdate)));
      const mine = this._byKind(id, pool), items = mine.slice(0, st.max);
      this._lists.set(id, items); (this._full ||= {})[id] = mine;
      sig(sec, JSON.stringify([JSON.stringify(this._c.home_style?.[id] || {}), cfg(this._c, 'image_style'), this._v.secOpen?.[id], this._v.secKind?.[id],
        JSON.stringify(this._kinds(id)), items.map((x) => [x.title, x.poster, x.lines])]), () => { this._fill(id, sec, SEC_TYPE_TITLE.upcoming, mine.length, items, id); });
    }
  }

  /** Coming Soon from Sonarr / Radarr (through Plex Center): each show's next episode and each movie's next release. */
  async _paintUpcomingArr(id, sec, st) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    let res;
    const tvId = this._tv()?.id;
    try { res = await cached(this._hass, `cal:soon:${ymd(start)}:${tvId || ''}`, 300000, () => ws(this._hass, 'calendar', { start: start.toISOString(), end: addDays(start, 60).toISOString(), tv: tvId })); }
    catch { return; }
    if (!sec.isConnected) return;
    const now = Date.now(), seen = new Set(), pool = [], have = this._plexKeys();
    const own = ['title_text', 'line1_text', 'line2_text', 'line3_text', 'line4_text', 'line5_text'].some((k) => this._c[k]);
    const rels = Array.isArray(st.s.releases) ? st.s.releases : REL_TYPES.map(([r]) => r), many = rels.length > 1;
    for (const ev of res.events || []) {
      if (!ev.all_day && new Date(ev.at).getTime() < now - 3 * 3600 * 1000) continue;   // already aired
      if (ev.kind === 'movie' && !rels.includes(ev.release)) continue;                  // a release type the section leaves out
      // already in the system (downloaded, in Plex, or in Recently Added / Continue / Next): not coming soon
      if (ev.has_file || ev.plex_key || this._alreadyIn(have, { type: ev.kind === 'movie' ? 'movie' : 'episode', title: ev.title, season: ev.season, episode: ev.episode })) continue;
      const k = ev.kind === 'episode' ? `tv:${ev.tvdb || ev.title}` : `mv:${ev.tmdb || ev.title}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const day = (ev.all_day ? parseYmd(ev.at) : new Date(ev.at)).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
      const time = this._calTime(ev), rel = (CAL_TYPES[ev.release] || CAL_TYPES.episode)[0];
      const badge = this._calBadge(ev);
      pool.push({ title: ev.title, poster: ev.poster || ev.fanart || '', art: ev.fanart || ev.poster || '', type: ev.kind === 'movie' ? 'movie' : 'episode',
        ...(ev.kind === 'episode' ? { show: ev.title, show_key: ev.plex_show || undefined, season: ev.season, episode: ev.episode } : {}),
        trailer: ev.trailer ? `https://www.youtube.com/watch?v=${ev.trailer}` : null, airdate: ev.at, summary: ev.overview || '', year: ev.year, ev,
        umc: { title: ev.title, episode: ev.episode_title || '', number: sxe(ev), airdate: ev.at, release: ev.kind === 'movie' ? `${rel} $date` : (ev.all_day ? '$day, $date' : '$day, $date $time'),
          runtime: ev.runtime || '', genres: (ev.genres || []).join(', '), studio: ev.network || ev.studio || '', rating: ev.rating ? `★ ${ev.rating}` : '', type_label: ev.kind === 'movie' && many ? rel : '', summary: ev.overview || '', year: ev.year },
        flag: !!badge, flag_text: badge,
        lines: own ? null : [ev.title, ev.kind === 'episode' ? [badge, sxe(ev), ev.episode_title].filter(Boolean).join(' · ') : rel, [day, time].filter(Boolean).join(' · '),
          [ev.network || ev.studio, ev.runtime ? `${ev.runtime} min` : ''].filter(Boolean).join(' · ')] });
    }
    if (own) for (const x of pool) x.lines = umcLines(x.umc, {}, this._c);   // the card's own line templates (Row text)
    const mine = this._byKind(id, pool), items = mine.slice(0, st.max);
    this._lists.set(id, items); (this._full ||= {})[id] = mine;
    sig(sec, JSON.stringify(['arr', JSON.stringify(this._c.home_style?.[id] || {}), own, cfg(this._c, 'image_style'), this._v.secOpen?.[id], this._v.secKind?.[id],
      JSON.stringify(this._kinds(id)), items.map((x) => [x.title, x.poster, x.lines])]), () => { this._fill(id, sec, SEC_TYPE_TITLE.upcoming, mine.length, items, id); });
  }

  /** Search every library from Home: results grouped by library replace the sections while there's a query. */
  async _homeSearch() {
    const main = this._root.querySelector('.plc-main');
    const q = this._v.query;
    main.classList.toggle('searching', !!q);
    let box = main.querySelector('[data-sec="search"]');
    if (!q) { box?.remove(); return; }
    if (!box) { box = document.createElement('div'); box.className = 'plc-sec plc-search-res'; box.dataset.sec = 'search'; main.prepend(box); }
    box.innerHTML = '<div class="plc-msg">Searching…</div>';
    const tv = this._tv();
    let groups;
    try { groups = await cached(this._hass, `search:${tv.id}:${q}`, REFRESH_MS, () => ws(this._hass, 'search', { tv: tv.id, query: q, limit: 30 })); }
    catch (e) { box.innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; return; }
    if (this._v.query !== q || !box.isConnected) return;
    if (!groups.length) { box.innerHTML = `<div class="plc-msg">Nothing matches “${esc(q)}”.</div>`; return; }
    box.innerHTML = groups.map((g, gi) => { this._lists.set(`search:${gi}`, g.items); return `<div class="plc-sec-h"><span class="name caps">${esc(g.library)}</span> <span class="n">${g.items.length}</span></div>
      <div class="plc-row">${g.items.map((it, i) => this._tile(it, `search:${gi}`, i)).join('')}</div>`; }).join('');
  }

  /** The sessions Watching now shows (every TV, or only the one in the selector). */
  _watchList() {
    // Plex keeps sessions of a TV that's been turned off: drop them (a resume card stands in when there's one)
    const plex = (peek('sessions') || []).filter((x) => {
      const t = this._tvForSession(x);
      if (!t) return true;
      if (tvPower(this._hass, t) === false) return false;
      return !(this._resumeFor(t) && (this._stuck(t) || (x.player_state === 'paused' && !realOn(this._hass, t))));
    });
    const resumes = this._tvs().filter((t) => this._resumeFor(t) && (!realOn(this._hass, t) || this._stuck(t))).map((t) => {
      const r = this._resumeFor(t);
      return { _tv: t.id, _resume: r, key: `resume:${t.id}`, title: r.show || r.title || r.app || 'Paused', type: r.type || r.kind };
    });
    const cur = this._tv(), all = [...plex, ...(cfg(this._c, 'watching_apps') ? this._appSessions() : []), ...resumes];
    return all.filter((x) => cfg(this._c, 'watching_tvs') !== 'selected' || this._tvForSession(x)?.id === cur?.id);
  }
  /** TVs playing another app (HBO Max, Netflix …), from the TV's own entity: Plex doesn't know about them. */
  _appSessions() {
    if (!this._hass) return [];
    const plex = peek('sessions') || [];
    return this._tvs().flatMap((tv) => {
      const np = nowPlaying(this._hass, tv, this._c);
      const app = np?.st?.attributes?.app_name || '';
      if (!np?.live || /plex/i.test(app) || plex.some((x) => this._tvForSession(x)?.id === tv.id)) return [];
      const at = np.st.attributes || {}, dur = Number(at.media_duration) || 0, pos = livePosition(np.st);
      return [{ _tv: tv.id, _app: true, type: 'app', key: `app:${tv.id}`, title: np.title, poster: np.art || undefined, logo: np.logo || undefined, app_name: app,
        player: [tvLabel(tv), app].filter(Boolean).join(' · '), player_state: np.st.state === 'paused' ? 'paused' : 'playing',
        progress: dur && pos != null ? Math.round((pos / dur) * 100) : 0 }];
    });
  }
  _paintWatching(target = null) {
    const pop = !!target;
    if (!target) {   // the Watching now popover too, when open, and the header chip's count
      const p2 = this._root?.querySelector('.plc-watchpop [data-wpop]');
      if (p2) this._paintWatching(p2);
      this._renderTopChip();
    }
    const sec = target || this._root?.querySelector('[data-sec="watching"]');
    if (!sec) return;
    const s = this._watchList();
    if (!s.length) { sec.innerHTML = pop ? '<div class="plc-msg">Nothing is playing.</div>' : ''; return; }
    const tvFor = (x) => this._tvForSession(x), wlk = lookOwn(this._c, 'watching');
    applyLook(sec, wlk);
    const fanBg = (x) => (wlk.image && wlk.image !== 'poster' && (x.art || x.poster)
      ? ` style="background-image:linear-gradient(90deg, rgba(0,0,0,.82), rgba(0,0,0,${wlk.image === 'fade' ? '.15' : '.55'})), url('${cssUrl(x.art || x.poster)}')"` : '');
    const place = watchPage(this._v.tab), coll = !pop && !!cfg(this._c, `watching_coll_${place}`);
    const open = !coll || (this._v.wOpen?.[place] ?? !cfg(this._c, `watching_collapsed_${place}`));
    sec.classList.toggle('closed', !open);
    const hIcon = cfg(this._c, 'watching_icon') ? '<ha-icon icon="mdi:account-eye"></ha-icon>' : '';
    const cpos = cfg(this._c, 'watching_chevron_pos'), cpx = Number(cfg(this._c, 'watching_chevron_px')) || 0, cw = cfg(this._c, 'watching_chevron_weight');
    const cst = [cpx ? `font-size:${cpx}px` : '', cw ? `font-weight:${cw}` : ''].filter(Boolean).join(';');
    const chev = coll && cfg(this._c, 'watching_chevron') ? `<span class="chev${cpos === 'end' ? ' end' : ''}" aria-hidden="true"${cst ? ` style="${cst}"` : ''}>›</span>` : '';
    const ch = (p) => (cpos === p ? chev : '');
    sec.innerHTML = `${pop ? '' : `<div class="plc-sec-h${coll ? ' tap' : ''}"${coll ? ` role="button" tabindex="0" data-wtoggle="${place}" aria-expanded="${open}"` : ''}>${hIcon}${ch('left')}<span>Watching now</span>${ch('right')} <span class="n">${s.length}</span>${ch('count')}${ch('end')}</div>`}<div class="plc-watch${pop ? ' pop' : ''}"${open ? '' : ' hidden'}>${s.map((x) => {
      if (x._resume) return this._resumeCardHtml(x);
      const tv = tvFor(x);
      return `
      <${tv ? `button class="plc-sess tap${wlk.image && wlk.image !== 'poster' ? ' fan' : ''}" data-sesstv="${esc(tv.id)}" title="Controls for ${esc(tvLabel(tv))}"` : `div class="plc-sess${wlk.image && wlk.image !== 'poster' ? ' fan' : ''}"`}${fanBg(x)}>${x._app ? `<div class="plc-sess-art app">${x.logo ? `<span class="plc-sess-logo">${appPh(x.logo, x.app_name)}</span>` : '<ha-icon icon="mdi:television-play"></ha-icon>'}${x.poster ? `<i style="background-image:url('${cssUrl(x.poster)}')"></i>` : ''}</div>`
        : `<div class="plc-sess-art"${x.poster ? ` style="background-image:url('${cssUrl(x.poster)}')"` : ''}></div>`}
        <div style="min-width:0">${fieldLines('watching', wlk, { title: x.show || x.title, number: x.type === 'episode' && x.season != null && x.episode != null ? `S${x.season} · E${x.episode}` : '',
          eptitle: x.type === 'episode' ? x.title : '', year: x.type === 'episode' ? '' : x.year, viewer: [x.user, x.player || x.device].filter(Boolean).join(' · '),
          state: x.player_state === 'paused' ? 'paused' : '' }).map(([, h], i) => `<div class="${i === 0 ? 'plc-t' : 'plc-s'}">${h}</div>`).join('')}
          <div class="plc-bar-track"><div class="plc-bar-fill" style="width:${Math.min(100, Number(x.progress) || 0)}%"></div></div></div>${tv ? '<ha-icon class="plc-sess-go" icon="mdi:remote-tv"></ha-icon>' : ''}</${tv ? 'button' : 'div'}>`;
    }).join('')}</div>`;
  }
  /** A Watching now card for a TV that's off with something to resume. */
  _resumeCardHtml(x) {
    const tv = this._tvs().find((t) => t.id === x._tv), r = x._resume, art = tv && this._resumeArt(tv, r);
    const sub = r.kind === 'plex' ? (r.type === 'episode' && r.season != null ? `S${r.season} · E${r.episode}${r.show && r.title ? ` · ${r.title}` : ''}` : '') : (r.app || '');
    const off = tvPower(this._hass, tv) !== true;
    return `<div class="plc-sess resume" role="button" tabindex="0" data-sesstv="${esc(x._tv)}" title="${esc(off ? 'Off · ready to resume' : 'Ready to resume')}">
      <div class="plc-sess-art app"><ha-icon icon="mdi:television-off"></ha-icon>${art ? `<i style="background-image:url('${cssUrl(art)}')"></i>` : ''}</div>
      <div style="min-width:0"><div class="plc-t">${esc(x.title)}</div>${sub ? `<div class="plc-s">${esc(sub)}</div>` : ''}
        <div class="plc-s plc-resume-st">${off ? 'TV off · ' : ''}${esc(this._pausedAt(r))} · ${esc(tvLabel(tv))}</div>
        <div class="plc-resume-btns"><button class="plc-btn main" data-resume="${esc(x._tv)}"><ha-icon icon="mdi:play-circle-outline"></ha-icon>Resume</button>
          <button class="plc-icon-btn" data-resumex="${esc(x._tv)}" title="Forget it"><ha-icon icon="mdi:close"></ha-icon></button></div></div></div>`;
  }

  _paintContinue(sec, items, force = false) {
    const st = secStyle(this._c, 'continue');
    if (!st.banner) {   // a row / column like the other sections (items to show, scroll, auto-rotate, image style)
      this._stopBanner('continue');
      items.forEach((x) => { x.lines = umcLines(plexAsUmc(x), PLEX_LINE_DEFAULTS, this._c); });   // the same Row text as Recently Added
      this._lists.set('continue', items);
      this._fill('continue', sec, 'Continue watching', items.length, items.slice(0, st.max), 'continue');
      return;
    }
    this._paintBanner('continue', sec, items, 'Continue watching', 'continue', force);
  }
  _heroAt(id) { return id === 'continue' ? this._v.hero || 0 : this._v.heroes?.[id] || 0; }
  _setHero(id, n) { if (id === 'continue') this._v.hero = n; else (this._v.heroes ||= {})[id] = n; }
  _stopBanner(id) { const k = `banner:${id}`; clearInterval(this._anim?.[k]); clearTimeout(this._anim?.[k]); if (this._anim) delete this._anim[k]; (this._bnTimer ||= {})[id] = null; }
  /** A section as a banner: one item at a time, big, with its own buttons, a pager and its cycle. */
  _paintBanner(id, sec, items, title, listId, force = false) {
    const lk = lookOwn(this._c, id), st = secStyle(this._c, id), layout = 'banner';
    (this._bnArgs ||= {})[id] = [title, listId];
    this._lists.set(listId, items);
    // the hubs refresh repaints every few seconds: only when something changed, or the auto-rotate restarts every time
    const sg = JSON.stringify([layout, this._c._screen, JSON.stringify(st.s), JSON.stringify(lk), this._heroAt(id), JSON.stringify(this._kinds(id)), items.map((x) => [x.key, x.title, x.offset, x.watched])]);
    if (!force && sec.dataset.cwsig === sg && sec.firstElementChild) return;
    sec.dataset.cwsig = sg;
    this._anim = this._anim || {};
    const AK = `banner:${id}`;
    if (st.auto === 'off') this._stopBanner(id);
    sec.className = 'plc-sec'; sec.removeAttribute('style'); sec.classList.add('banner');
    applyLook(sec, lk);
    sec.style.setProperty('--plc-fade-ms', `${Math.max(0, Number(st.fade_ms))}ms`);
    if (st.fit?.lih) { sec.style.setProperty('--plc-li-h', st.fit.lihm || st.fit.lih); sec.style.setProperty('--plc-size', String(st.fit.fs || st.fit.size)); }   // Match heights
    else if (st.item_h !== undefined) { sec.style.setProperty('--plc-li-h', `${Number(st.item_h)}px`); sec.style.setProperty('--plc-size', String(st.size / 100)); }
    else { sec.style.removeProperty('--plc-li-h'); sec.style.removeProperty('--plc-size'); }
    if (st.fit) sec.style.setProperty('--plc-secw', `${st.fit.secw}%`); else sec.style.removeProperty('--plc-secw');
    // one timer for the banner, kept across repaints (a repaint must not restart it); it reads the current list each time
    const tsig = JSON.stringify([st.auto, st.scroll_dir, st.speed, st.fade_ms, cfg(this._c, 'stagger_rotate'), cfg(this._c, 'stagger_gap'), this._stepSections()]);
    if (st.auto !== 'off' && items.length > 1 && !this._still()) {   // reduced motion: it still steps, without the slide / fade (see the CSS)
      this._bnTimer ||= {};
      if (!this._anim[AK] || this._bnTimer[id] !== tsig) {
        clearInterval(this._anim[AK]); clearTimeout(this._anim[AK]);
        this._bnTimer[id] = tsig;
        const ms = Math.max(0, Number(st.fade_ms)), [off, period] = this._stepTiming(id, Math.max(2, Number(st.s.speed ?? 5) || 5) * 1000 + 2 * ms);
        const step2 = () => {
          const box = this._root?.querySelector(`[data-sec="${id}"]`), list = this._lists.get(listId) || [];
          if (!box || !box.isConnected || list.length < 2 || this._cwHold) return;   // paused only while the pointer is on its buttons
          const hero = box.querySelector('.plc-hero'), nxt = list[(this._heroAt(id) + 1) % list.length];
          preloadImages(`url('${cssUrl(nxt?.art || nxt?.still || nxt?.poster || '')}')`);
          const slide = st.auto === 'scroll', dir = st.scroll_dir || 'left';
          if (slide) { box.classList.add('plc-sliding'); hero?.classList.add('plc-slide', `to-${dir}`); } else hero?.classList.add('plc-fade', 'out');
          setTimeout(() => {
            if (!box.isConnected) return;
            this._setHero(id, (this._heroAt(id) + 1) % list.length); this._paintBanner(id, box, list, title, listId, true);
            const nh = box.querySelector('.plc-hero');
            if (!nh) return;
            if (slide) { nh.classList.add('plc-slide', `from-${dir}`); void nh.offsetWidth; nextFrame(() => nh.classList.remove(`from-${dir}`)); setTimeout(() => box.classList.remove('plc-sliding'), ms + 50); }
            else { nh.classList.add('plc-fade', 'out'); void nh.offsetWidth; nextFrame(() => nh.classList.remove('out')); }
          }, ms);
        };
        if (off) this._anim[AK] = setTimeout(() => { this._anim[AK] = setInterval(whenShown(step2), period); }, off);
        else this._anim[AK] = setInterval(whenShown(step2), period);
      }
    } else this._stopBanner(id);
    if (!items.length) { sec.innerHTML = `<div class="plc-hero${st.item_h !== undefined || st.fit?.lih ? ' fixh' : ''}${st.banner_img === 'top' ? ' top' : ''}"><div class="plc-hero-img"></div><div class="plc-hero-info"><div class="plc-eyebrow">${esc(st.s.title || title)}</div><div class="plc-meta">Nothing here.</div></div></div>`; return; }
    const i = Math.min(this._heroAt(id), items.length - 1), it = items[i];
    const ep = it.type === 'episode' && it.season != null;
    let eyebrow, big, metas = [], left = '', btns;
    const play = (label) => (it.key && ['movie', 'episode', 'show'].includes(it.type) ? `<button class="plc-btn main" data-qplay="${esc(listId)}|${i}" data-direct><ha-icon icon="mdi:play"></ha-icon>${label}</button>` : '');
    const details = `<button class="plc-btn" data-open="${esc(listId)}|${i}"><ha-icon icon="mdi:information-outline"></ha-icon>Details</button>`;
    if (id === 'continue') {
      eyebrow = `Continue watching on ${tvLabel(this._tv())}`; big = it.show || it.title;
      metas = [ep ? `Season ${it.season}, Episode ${it.episode} · ${it.title}` : [it.year, it.duration ? fmtTime(it.duration) : ''].filter(Boolean).join(' · ')];
      left = it.offset ? `${fmtTime(it.offset)} of ${fmtTime(it.duration)} · ends ${endsAt((it.duration || 0) - it.offset, cfg(this._c, 'clock'))} if started now` : '';
      btns = `<button class="plc-btn main" data-qplay="continue|${i}" data-direct><ha-icon icon="mdi:play"></ha-icon>Resume${it.offset ? ` ${fmtTime(it.offset)}` : ''}</button>
          <button class="plc-btn" data-qrestart="continue|${i}"><ha-icon icon="mdi:restart"></ha-icon>Start over</button>
          <button class="plc-btn" data-cwmark="${i}" title="Mark as watched"><ha-icon icon="mdi:check"></ha-icon>Mark watched</button>${this._openShowHtml(it)}`;
    } else if (it.lines || it.umc) {   // Coming Soon (and rows from upcoming-media sensors): their Row text lines
      const ln = (it.lines || []).filter(hasText);
      eyebrow = st.s.title || title; big = ln[0] || it.title; metas = ln.slice(1, 4);
      btns = `${play('Play')}${it.trailer ? `<button class="plc-btn" data-trailerli="${esc(listId)}|${i}"><ha-icon icon="mdi:movie-play-outline"></ha-icon>Trailer</button>` : ''}${details}`;
    } else {   // Next Episode, Recently Added
      eyebrow = st.s.title || title; big = it.show || it.title;
      metas = [ep ? `Season ${it.season}, Episode ${it.episode} · ${it.title}` : [it.year, it.duration ? fmtTime(it.duration) : ''].filter(Boolean).join(' · '), it.genres?.slice?.(0, 3).join(', ') || ''].filter(Boolean);
      btns = `${play('Play')}${details}${this._openShowHtml(it)}`;
    }
    const img = it.art || it.still || it.poster;
    // the section's own Text Lines (as on its rows): line 1 is the title, the rest the info lines
    const fl = id !== 'continue' && st.look?.fields ? fieldLines('row', st.look, rowVals(it, this._c)) : null;
    const bigHtml = fl ? (fl[0]?.[1] || esc(it.title)) : esc(big), metaHtml = fl ? fl.slice(1).map(([, h]) => h) : metas.map((m) => esc(m));
    const kinds = this._kinds(id), chips = id !== 'continue' && st.chips ? `<span class="plc-kchips">${[['movie', 'Movies'], ['show', 'TV']].map(([v, n]) => this._kindChip(id, v, n, kinds[v])).join('')}</span>` : '';
    if (!sec.dataset.cwhold) {
      sec.dataset.cwhold = '1';
      sec.addEventListener('pointerover', (e) => { this._cwHold = e.pointerType === 'mouse' && !!e.target.closest?.('.plc-btns, .plc-pager'); });
      sec.addEventListener('pointerleave', () => { this._cwHold = false; });
    }
    nextFrame(() => this._fitBanners());
    sec.innerHTML = `<div class="plc-hero${st.item_h !== undefined || st.fit?.lih ? ' fixh' : ''}${st.banner_img === 'top' ? ` top pos-${st.img_pos}` : ''}"><div class="plc-hero-img"${img ? ` style="background-image:url('${cssUrl(img)}')"` : ''}></div>
      <div class="plc-hero-info"><div class="plc-eyebrow">${esc(eyebrow)}</div>
        <h2 class="plc-big">${bigHtml}</h2>${metaHtml.map((m) => `<div class="plc-meta">${m}</div>`).join('')}
        ${it.progress && id === 'continue' ? `<div class="plc-bar-track"><div class="plc-bar-fill" style="width:${it.progress}%"></div></div><div class="plc-meta">${esc(left)}</div>` : ''}
        <div class="plc-btns">${btns}</div>
        <div class="plc-pager"><span class="plc-pg"><button class="plc-icon-btn" data-hero="${esc(id)}|-1" title="Previous"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
          ${i + 1} / ${items.length}<button class="plc-icon-btn" data-hero="${esc(id)}|1" title="Next"><ha-icon icon="mdi:chevron-right"></ha-icon></button></span>
          ${items.length > 1 && st.cycle_chip ? this._cycleChip(id, st) : ''}${chips}${items.length > 1 && st.view_all ? `<span class="plc-viewall" role="button" tabindex="0" data-viewsec="${esc(id)}">View all →</span>` : ''}</div></div></div>`;
  }

  /** A Home section in its style: plain heading or collapsible bar; poster/fanart row or upcoming-media list. */
  _sectionHtml(id, sec, title, total, items, listId, extraHead = '') {
    const st = this._pageFit(id, secStyle(this._c, id));
    sec.setAttribute('style', secVars(st));
    applyLook(sec, st.look, st.s);
    const open = this._v.secOpen?.[id] ?? !st.collapsed;
    sec.classList.toggle('closed', st.collapsible && !open);
    title = st.s.title || title;
    const count = `${total} ${total === 1 ? 'item' : 'items'}`;
    const icon = st.show_icon && st.icon ? `<ha-icon icon="${esc(st.icon)}"></ha-icon>` : '';
    const name = st.show_title ? `<span class="name ${st.head_style}">${esc(title)}</span>` : '<span class="name"></span>';
    const kinds = this._kinds(id);
    const chips = st.chips ? `<span class="plc-kchips">${[['movie', 'Movies'], ['show', 'TV']].map(([v, n]) => this._kindChip(id, v, n, kinds[v])).join('')}</span>` : '';
    const hcls = `${st.head_style}-h${st.divider ? ' div' : ''}`;
    const slot = { l: [], c: [], r: [] }, at = (p) => (p === 'center' ? 'c' : p === 'right' ? 'r' : 'l');
    const ttl = st.collapsible ? `${icon}${name}` : `${icon}${name}${st.show_count && st.count_pos === 'title' ? ` <span class="n">${total}</span>` : ''}`;
    slot[at(st.title_pos)].push(`<span class="plc-sec-tt">${ttl}</span>`);
    if (chips) slot[at(st.chips_pos)].push(chips);
    const more = Math.max(total, items.length) > st.show;   // more than fits at once
    if (more && st.cycle_chip) slot[at(st.cycle_pos)].push(this._cycleChip(id, st));
    const va = more && st.view_all && !extraHead, cnt = !st.collapsible && st.show_count ? `<span class="n">${total}</span>` : '';
    if (va) slot[at(st.viewall_pos)].push(`<span class="plc-viewall" role="button" tabindex="0" data-viewsec="${esc(id)}">View all →</span>${st.count_pos === 'viewall' ? cnt : ''}`);
    if (st.collapsible) slot.r.push(`${st.show_count ? `<span class="n">${esc(total ? count : 'None')}</span>` : ''}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>`);
    else if (extraHead) slot.r.push(extraHead);
    if (cnt && (st.count_pos === 'right' || (st.count_pos === 'viewall' && !va))) slot.r.push(cnt);   // no View all: far right
    const noc = slot.c.length ? '' : ' noc';
    const slots = `<span class="sl l">${slot.l.join('')}</span><span class="sl c">${slot.c.join('')}</span><span class="sl r">${slot.r.join('')}</span>`;
    const head = st.collapsible
      ? `<button class="plc-sec-bar slots${noc} ${hcls}${total ? ' has' : ''}" data-secbar="${esc(id)}">${slots}</button>`
      : `<div class="plc-sec-h slots${noc} ${hcls}">${slots}</div>`;
    // everything fits: no cycling (it would scroll or fade the same items round and round)
    const auto = more ? st.auto : 'off';
    const page = auto === 'fade' ? this._fadePage?.[id] || 0 : 0;
    const body = this._sectionItems(more ? st : { ...st, auto: 'off', scroll: false }, items, listId, page);
    const mode = auto === 'scroll' ? 'scroll auto' : auto === 'fade' ? 'limit fadeset' : st.scroll && more ? 'scroll' : 'limit';
    return `${head}<div class="plc-sec-body ${mode}${st.fit?.tw ? ` fit${st.fit.th ? ' fith' : ''}` : st.item_h !== undefined ? ' fixh' : st.size !== undefined ? ' sized' : ''}" data-secbody="${esc(id)}">${body}</div>`;
  }

  /** The items of a section: all of them when it scrolls, else one page of `show` (fade pages rotate). */
  _sectionItems(st, items, listId, page = 0) {
    const fan = st.image === 'fanart';
    const flagOn = st.flag;
    const scrolls = st.scroll || st.auto === 'scroll';
    const n = st.show;
    const idx = scrolls ? items.map((_, j) => j) : Array.from({ length: Math.min(n, items.length) }, (_, k) => (page * n + k) % items.length);
    const sel = idx.map((j) => [items[j], j]);
    let body;
    if (!items.length) body = '<div class="plc-msg">Nothing here.</div>';
    else if (st.layout === 'list') {
      body = `<div class="plc-list plc-fade">${sel.map(([it, j]) => {
        const img = fan ? (it.art || it.poster) : (it.poster || it.art);
        const lines = it.lines || [];
        const qp = it.key && ['movie', 'episode', 'show'].includes(it.type) ? `<span class="plc-play" data-qplay="${esc(listId)}|${j}" role="button" title="Play"><ha-icon icon="mdi:play"></ha-icon></span>` : '';
        return `<button class="plc-li${fan ? '' : ' poster'}" data-open="${esc(listId)}|${j}"><div class="plc-li-img"${lazyBg(img)}></div>
          <div class="plc-li-text">${st.look?.fields ? rowFieldsHtml(st.look, rowVals(it, this._c)) : `<div class="plc-t">${esc(lines[0] || it.title)}</div>${lines.slice(1).map((l, n) => (hasText(l) ? `<div class="plc-s l${n + 1}">${esc(l)}</div>` : '')).join('')}`}</div>
          ${flagOn ? flagsHtml(it, st, `${listId}|${j}`) : ''}${qp}</button>`;
      }).join('')}</div>`;
    } else {
      body = `<div class="plc-row plc-fade${fan ? ' fanart' : ''}">${sel.map(([it, j]) => this._tile({ ...it, flag: flagOn && it.flag }, listId, j,
        { fanart: fan, fade: !!st.fade, lines: it.lines || null, look: st.look, st })).join('')}</div>`;
    }
    return body;
  }

  /** Fill a section and start its auto scroll / fade (stopped on the next fill or when the card leaves). */
  _fill(id, sec, title, total, items, listId, extraHead = '') {
    (this._fillArgs ||= {})[id] = [title, total, items, listId, extraHead];
    if (id !== 'continue' && secStyle(this._c, id).banner) { this._paintBanner(id, sec, items, title, listId); return; }
    if (sec.classList.contains('banner')) { this._stopBanner(id); sec.classList.remove('banner'); delete sec.dataset.cwsig; }
    sec.innerHTML = this._sectionHtml(id, sec, title, total, items, listId, extraHead);
    this._anim = this._anim || {};
    clearInterval(this._anim[id]); clearTimeout(this._anim[id]); delete this._anim[id];
    if (this._measurePage(id, sec, items)) { this._fill(id, sec, title, total, items, listId, extraHead); return; }
    const st = this._pageFit(id, secStyle(this._c, id));
    const reduce = !cfg(this._c, 'full_motion') && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (st.auto === 'off' || items.length <= st.show || this._still()) return;   // reduced motion: rows step an item at a time instead of gliding
    const body = sec.querySelector('[data-secbody]');
    let paused = false;
    body.addEventListener('pointerenter', () => { paused = true; });
    body.addEventListener('pointerleave', () => { paused = false; });
    if (st.auto === 'scroll') {
      const stg = this._stagger(id), step = 50, px = Math.max(1, st.speed) * (1 + (stg ? (stg - 0.5) * 0.3 : 0)) * step / 1000;
      // Left / Up: the items move left / up (forward); Right / Down: they move right / down (from the end back)
      const back = st.scroll_dir === 'right' || st.scroll_dir === 'down';
      let posf = null, started = false, lastJump = 0, waitUntil = Date.now() + stg * 4000;
      // Almost all of it fits (less than half an item hidden: two items and a sliver): scrolling would only bounce over
      // the sliver, so the items share the space exactly instead, and nothing moves.
      const fitsAlmost = () => {
        const box = body.querySelector('.plc-row, .plc-list');
        if (!box?.isConnected || body.classList.contains('fitall')) return body.classList.contains('fitall');
        const horiz = box.classList.contains('plc-row'), t = box.firstElementChild?.getBoundingClientRect();
        const end = horiz ? box.scrollWidth - box.clientWidth : box.scrollHeight - box.clientHeight;
        const sz = t ? (horiz ? t.width : t.height) : 0;
        if (!sz || end > sz / 2) return false;
        body.classList.add('fitall'); if (horiz) box.scrollLeft = 0; else box.scrollTop = 0;
        clearInterval(this._anim[id]); delete this._anim[id];
        return true;
      };
      nextFrame(fitsAlmost);
      this._anim[id] = setInterval(() => {
        if (Date.now() < waitUntil || pageHidden()) return;
        const box = body.querySelector('.plc-row, .plc-list');
        if (!box || paused || !box.isConnected) return;
        if (fitsAlmost()) return;
        const horiz = box.classList.contains('plc-row');
        const end = horiz ? box.scrollWidth - box.clientWidth : box.scrollHeight - box.clientHeight;
        const set = (v) => { if (horiz) box.scrollLeft = v; else box.scrollTop = v; };
        if (!started) { started = true; if (back) { posf = end; set(end); return; } }
        // its own position (a fraction of a pixel a tick): some screens round small scroll steps away, which would stall it
        const pos0 = horiz ? box.scrollLeft : box.scrollTop;
        if (posf === null || Math.abs(posf - pos0) > 3) posf = pos0;   // someone scrolled it: carry on from there
        let move = px;
        if (reduce) {
          const t = box.firstElementChild?.getBoundingClientRect(), sz = t ? (horiz ? t.width : t.height) + 12 : 200;
          if (Date.now() - lastJump < Math.min(6000, Math.max(2500, (sz / Math.max(1, st.speed)) * 1000))) return;
          lastJump = Date.now(); move = sz;
        }
        posf = back ? (posf <= 1 ? end : Math.max(0, posf - move)) : (posf >= end - 1 ? 0 : Math.min(end, posf + move));
        set(posf);
      }, step);
    } else {
      const pages = Math.ceil(items.length / st.show), [off, period] = this._stepTiming(id, Math.max(2, st.speed) * 1000 + 2 * st.fade_ms);
      const tick = () => {
        if (paused || !body.isConnected) return;
        const box = body.querySelector('.plc-fade');
        this._fadePage = { ...(this._fadePage || {}), [id]: ((this._fadePage?.[id] || 0) + 1) % pages };
        const next = this._sectionItems(st, items, listId, this._fadePage[id]);
        preloadImages(next);   // so the next set is ready when it fades in (no pop-in that makes the fade-in look shorter)
        box?.classList.add('out');
        setTimeout(() => {
          if (!body.isConnected) return;
          body.innerHTML = next;
          const nb = body.querySelector('.plc-fade');
          if (nb) { nb.classList.add('out'); void nb.offsetWidth; nextFrame(() => nb.classList.remove('out')); }
        }, st.fade_ms);
      };
      if (off) this._anim[id] = setTimeout(() => { if (body.isConnected) this._anim[id] = setInterval(whenShown(tick), period); }, off);
      else this._anim[id] = setInterval(whenShown(tick), period);
    }
  }

  /** A poster row that shows a page at a time (Cycle Fade or off): as many as fit across when its posters have a set
   *  size (matched row height, Item height / Size), not only Items to show, so no empty space is left at the end. */
  _pageFit(id, st) {
    const n = this._pageN?.[id];
    return n && n.sig === this._pageSig(st) && n.n > st.show ? { ...st, show: n.n } : st;
  }
  _pageSig(st) { return `${this._c._screen}|${st.show}|${st.size}|${st.item_h}|${st.fit?.tw}|${st.fit?.th}`; }
  /** Measure how many posters fit in the row; true when that changed (paint again). */
  _measurePage(id, sec, items) {
    const st = secStyle(this._c, id);
    if (st.layout !== 'row' || st.banner || st.scroll || st.auto === 'scroll') return false;
    const row = sec.querySelector('.plc-sec-body .plc-row'), tile = row?.querySelector(':scope > .plc-tile');
    const rw = row?.clientWidth || 0, tw = tile?.getBoundingClientRect?.().width || 0;
    if (!rw || !tw) return false;
    const fits = Math.max(1, Math.floor((rw + 12) / (tw + 12) + 0.02)), sig = this._pageSig(st), old = this._pageN?.[id];
    const n = Math.min(fits, items.length);
    if (old?.sig === sig && Math.abs(old.rw - rw) < 2) return false;   // measured once per size: painting again can't loop
    this._pageN = { ...(this._pageN || {}), [id]: { sig, n, rw } };
    return n > st.show && !(old?.sig === sig && old.n === n);
  }

  /** Stagger (card-wide option): 0…1, this section's place among the auto-rotating ones on Home. */
  _stagger(id) {
    if (!cfg(this._c, 'stagger_rotate')) return 0;
    const ids = homeOrder(this._c).filter((x) => homeVisible(this._c, x) && secStyle(this._c, x).auto !== 'off');
    const i = ids.indexOf(id);
    return i <= 0 ? 0 : i / ids.length;
  }
  /** The sections that change in steps (fade, and the banner's slide), in Home order, with their own cycle (ms). */
  _stepSections() {
    const out = [];
    for (const x of homeOrder(this._c)) {
      if (!homeVisible(this._c, x)) continue;
      const st = secStyle(this._c, x);
      const banner = st.banner;
      if (st.auto === 'fade' || (banner && st.auto === 'scroll')) {
        const sp = banner ? Number(st.s.speed ?? 5) || 5 : st.speed;
        out.push([x, Math.max(2, sp) * 1000 + 2 * Math.max(0, Number(st.fade_ms))]);
      }
    }
    return out;
  }
  /** When this section changes: [first delay, cycle] in ms. Staggered: one at a time, "Time between sections" apart. */
  _stepTiming(id, own) {
    if (!cfg(this._c, 'stagger_rotate')) return [0, own];
    const list = this._stepSections(), i = list.findIndex(([x]) => x === id);
    if (i < 0) return [0, own];
    const gap = Math.max(0, Number(cfg(this._c, 'stagger_gap'))) * 1000;
    const round = Math.max(gap * list.length, ...list.map(([, p]) => p));
    return [i * gap, round];
  }

  async _renderExtraCards() {
    const box = this._root.querySelector('.plc-cards');
    if (!box) return;
    if (!this._extra.length && window.loadCardHelpers) {
      try {
        const helpers = await window.loadCardHelpers();
        this._extra = this._c.home_cards.map((conf) => { const el = helpers.createCardElement(conf); el.hass = this._hass; return el; });
      } catch (e) { box.innerHTML = `<div class="plc-msg err">Extra cards: ${esc(e?.message || e)}</div>`; return; }
    }
    if (box.isConnected) box.replaceChildren(...this._extra);
  }
}

const STYLE_KEYS = ['search_width', 'screen_offset', 'poster_width', 'corner_radius', 'title_size', 'line_size', 'header_size', 'section_size', 'card_padding', 'card_radius',
  'card_border_width', 'card_shadow', 'box_shadows', 'text_shadows', 'layout', ...Object.keys(COLOR_DEFS)];
/** The buttons that start playback (held, when "Hold to play" is on). */
const HOLD_SEL = '[data-play], [data-qplay], [data-qrestart], [data-sheetplay], [data-calplay], [data-resume], [data-trailergo], [data-trailerli], [data-caltrailer]';
const HOLDS = [['[data-markall]', 'hold_markall_ms', 'Mark all'], ['[data-mark], [data-cwmark]', 'hold_mark_ms', 'Mark watched'], [HOLD_SEL, 'hold_ms', 'Play']];
/** Run after the browser has painted (so a CSS transition starts from the state just set). */
const nextFrame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => requestAnimationFrame(fn)) : setTimeout(fn, 30));
/** Start loading the images in some HTML (background-image urls, and lazy ones) before it is shown. */
function preloadImages(html) {
  if (typeof Image === 'undefined') return;
  for (const m of String(html).matchAll(/url\('([^']+)'\)|data-bg="([^"]+)"/g)) { const im = new Image(); im.src = m[1] || m[2]; }
}
/** True while the page is in the background (another tab, the app in the background, the screen off). */
const pageHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
/** A timer callback that does nothing while the page is hidden (2026.12.17): no polling or rotating in the background. */
const whenShown = (fn) => () => { if (!pageHidden()) fn(); };
const LAZY = { io: null };
/** A lazy background image (2026.12.17): ` data-bg="…"` instead of an inline style. The card's LAZY observer sets the
 *  image once the element is within about a screen of view, so rows of 30 titles don't load 30 posters up front. */
const lazyOk = () => typeof IntersectionObserver === 'function' && typeof MutationObserver === 'function' && !LAZY.off;
const lazyBg = (u) => (!u ? '' : lazyOk() ? ` data-bg="${cssUrl(u)}"` : ` style="background-image:url('${cssUrl(u)}')"`);

function lazyShow(el) { const u = el.dataset.bg; if (!u) return; el.style.backgroundImage = `url('${u}')`; delete el.dataset.bg; }
/** Watch every [data-bg] in a subtree. Without IntersectionObserver (old browsers, tests) the image is set at once. */
function lazyWatch(root) {
  if (!root?.querySelectorAll) return;
  const els = root.matches?.('[data-bg]') ? [root, ...root.querySelectorAll('[data-bg]')] : [...root.querySelectorAll('[data-bg]')];
  if (!els.length) return;
  if (typeof IntersectionObserver !== 'function' || LAZY.off) { els.forEach(lazyShow); return; }
  // rootMargin: a screen above and below; scrollMargin (where supported): a screen to the sides inside the
  // horizontal rows, so the next posters are loaded before they scroll in
  LAZY.io ||= new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { LAZY.io.unobserve(e.target); lazyShow(e.target); } },
    { rootMargin: '100% 0px', scrollMargin: '0px 100%' });
  for (const el of els) LAZY.io.observe(el);
}
function sig(node, s, paint) { if (node.dataset.sig === s) return; node.dataset.sig = s; paint(); }
const cssUrl = (u) => String(u).replace(/['"\\()\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);   // encodeURIComponent leaves ' ( ) as they are

Object.assign(PlexCenterCard.prototype, {
  // ---- library

  _libKey() { const l = this._libraries().find((x) => x.key === this._v.tab || x.title === this._v.tab); return l?.key; },
  _itemsKey(start = 0) { const v = this._v; return `items:${this._tv().id}:${this._libKey()}:${v.sort}:${v.unwatched ? 1 : 0}:${v.query}:${v.genre || ''}:${v.decade || ''}:${v.rating || ''}:${v.short ? 1 : 0}:${start}`; },

  _renderLibrary(main) {
    const lib = this._libKey();
    if (!lib) { main.innerHTML = '<div class="plc-msg">Loading…</div>'; return; }
    const list = this._v.view === 'list', lk = lookOwn(this._c, 'library');
    this._libImg = lk.image ? (lk.image === 'poster' ? 'poster' : 'fanart') : cfg(this._c, 'image_style');
    this._libFade = lk.image === 'fade';
    const watch = watchOn(this._c, 'lib') ? '<div class="plc-sec plc-libwatch" data-sec="watching"></div>' : '';
    main.innerHTML = `${watch}<div class="plc-gridwrap${this._jumpOn() ? ' jump' : ''}"><div class="plc-grid${list ? ' list' : this._libImg === 'fanart' ? ' fanart' : ''}"></div><div class="plc-sentinel"></div><div class="plc-jump-slot"></div></div>`;
    this._lists.set('grid', []);
    applyLook(main.querySelector('.plc-gridwrap'), lk);
    if (watch) this._paintWatching();
    this._page(main, 0);
    this._paintJump(main);
  },

  /** The A–Z bar: only for an A → Z list without search or filters (the letter counts are for the whole library). */
  _jumpOn() {
    const v = this._v;
    return !!cfg(this._c, 'jump_bar') && v.tab !== 'home' && v.tab !== 'calendar' && v.sort === 'title' && !v.query && !v.unwatched && !v.genre && !v.decade && !v.rating && !v.short;
  },
  async _paintJump(main, active = null) {
    const slot = main.querySelector('.plc-jump-slot');
    if (!slot || !this._jumpOn()) return;
    const tv = this._tv(), lib = this._libKey(), key = `letters:${tv.id}:${lib}`;
    let res;
    try { res = await cached(this._hass, key, REFRESH_MS * 10, () => ws(this._hass, 'letters', { tv: tv.id, library: lib })); } catch { return; }
    if (!slot.isConnected || (res.letters || []).length < 2) return;
    slot.innerHTML = `<nav class="plc-jump">${res.letters.map((l) => `<button class="plc-jump-l${active === l.start ? ' on' : ''}" data-jump="${l.start}" title="${esc(l.letter)} (${l.size})">${esc(l.letter)}</button>`).join('')}</nav>`;
  },

  async _page(main, start) {
    const grid = main.querySelector('.plc-grid');
    if (!grid) return;
    const key = this._itemsKey(start), tv = this._tv(), v = this._v;
    const req = { tv: tv.id, library: this._libKey(), start, size: PAGE, sort: v.sort, ...(v.unwatched ? { unwatched: true } : {}), ...(v.query ? { query: v.query } : {}),
      ...(v.genre ? { genre: v.genre } : {}), ...(v.decade ? { decade: Number(v.decade) } : {}), ...(v.rating ? { content_rating: v.rating } : {}), ...(v.short ? { max_minutes: 120 } : {}) };
    if (!peek(key) && start === 0) grid.innerHTML = '<div class="plc-msg">Loading…</div>';
    let res;
    try { res = await cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'items', req)); }
    catch (e) { grid.innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; return; }
    if (!grid.isConnected || this._itemsKey(start) !== key) return;
    if (start === 0) grid.innerHTML = '';
    const list = this._lists.get('grid');
    const from = list.length;
    list.push(...res.items);
    const fan = (this._libImg || cfg(this._c, 'image_style')) === 'fanart';
    grid.insertAdjacentHTML('beforeend', res.items.map((it, k) => (grid.classList.contains('list') ? this._lrow(it, 'grid', from + k) : this._tile(it, 'grid', from + k, { fanart: fan, fade: !!this._libFade, look: lookOwn(this._c, 'library') }))).join(''));
    if (!list.length) grid.innerHTML = `<div class="plc-msg">${v.query ? 'Nothing matches.' : 'Nothing here.'}</div>`;
    this._io?.disconnect();
    if (res.more && typeof IntersectionObserver !== 'undefined') {
      this._io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { this._io.disconnect(); this._page(main, start + PAGE); } }, { rootMargin: '600px' });
      this._io.observe(main.querySelector('.plc-sentinel'));
    }
  },

  // ---- detail

  _item(ref) { const [list, i] = String(ref || '').split('|'); return { list, i: Number(i), item: (this._lists.get(list) || [])[Number(i)] }; },

  async _renderDetail() {
    this._armPopup();
    const slot = this._root.querySelector('.plc-detail-slot');
    const body = this._root.querySelector('.plc-body');
    const d = this._v.detail;
    const base = d && (this._lists.get(d.list) || [])[d.i];
    body.classList.toggle('with-detail', !!base);
    if (!base) { slot.innerHTML = ''; return; }
    const tv = this._tv();
    const key = base.key && `item:${tv.id}:${base.key}`;
    const it = { ...base, ...(key ? peek(key) || {} : {}) };
    this._detailItem = it;
    const img = it.art || it.still || it.poster;
    const meta = [it.year, it.content_rating, (it.genres || []).join(', '), it.studio].filter(Boolean).join(' · ');
    const umc = it.umc ? (it.lines || []).slice(1).filter(Boolean).map((l) => `<div class="plc-meta">${esc(l)}</div>`).join('') : '';
    const summary = it.summary || it.umc?.summary;
    const playable = it.key && ['movie', 'episode', 'show'].includes(it.type);
    const resume = it.offset ? `Resume ${fmtTime(it.offset)}` : (it.type === 'show' && it.next ? `Play S${it.next.season} · E${it.next.episode}` : 'Play');
    const ends = it.duration ? `<div class="plc-meta">Ends at ${esc(endsAt(it.duration - (it.offset || 0), cfg(this._c, 'clock')))} if started now</div>` : '';
    const isEp = it.type === 'episode';
    const soon = it.ev ? this._calInfo(it.ev) : it.umc ? (() => {   // upcoming-media sensor items
      const u = it.umc, d = it.airdate ? new Date(it.airdate) : null, rt = Number.parseInt(u.runtime, 10);
      return { eyebrow: [d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Coming soon'],
        title: it.title, sub: u.episode || '', se: String(u.number || '').replace(/^S0*(\d+)E0*(\d+)$/i, 'S$1 · E$2'), runtime: rt ? fmtRun(rt * 60) : '', status: '',
        meta: [u.year, u.studio, u.genres].filter(Boolean).join(' · ') };
    })() : null;
    const eyebrow = isEp ? ['Episode'] : it.type === 'show' ? ['TV show'] : it.type === 'movie' ? ['Movie'] : null;
    const sub = isEp ? (it.show ? it.title : '') : (it.type === 'show' && it.episodes ? `${it.episodes} episodes${it.watched_episodes ? ` · ${it.watched_episodes} watched` : ''}` : '');
    const se = isEp && it.season != null ? `S${it.season} · E${it.episode}` : '';
    const inline = !playable && !this._canPick(it);   // nothing to play (Coming Soon): the buttons sit on the first text row
    const acts = `<button class="plc-chip plc-act" data-trailergo title="${it.trailer_key || it.trailer ? 'Trailer' : 'No trailer known: searches YouTube'}"><ha-icon icon="mdi:movie-open-play"></ha-icon>Trailer</button>
          ${it.key && it.type === 'show' ? `<button class="plc-chip plc-act" data-markall="${it.watched ? 0 : 1}"><ha-icon icon="mdi:${it.watched ? 'eye-off-outline' : 'check-all'}"></ha-icon>${it.watched ? 'Mark all unwatched' : 'Mark all watched'}</button>`
            : it.key && ['movie', 'episode'].includes(it.type) ? `<button class="plc-chip plc-act" data-mark="${it.watched ? 0 : 1}"><ha-icon icon="mdi:${it.watched ? 'eye-off-outline' : 'check'}"></ha-icon>${it.watched ? 'Mark unwatched' : 'Mark watched'}</button>` : ''}`;
    const moreEps = isEp && !!it.show_key && !inline;   // an episode: its show's other episodes in this pane
    if (this._v.moreEps && this._v.moreEps !== it.key) this._v.moreEps = null;
    slot.innerHTML = `<div class="plc-detail">${this._infoHtml({ art: img, poster: it.poster, close: 'data-close',
      overlay: moreEps ? this._openShowHtml(it, 'plc-chip plc-detail-tl') : '',
      eyebrow: soon ? soon.eyebrow : eyebrow, title: soon ? soon.title : (it.show || it.title), sub: soon ? soon.sub : sub, se: soon ? soon.se : se,
      rating: this._ratingPills(it), runtime: soon ? soon.runtime : it.duration ? fmtRun(it.duration) : '', badges: it.badges, status: soon?.status,
      body: `${inline ? `<div class="plc-meta plc-target plc-firstrow">${esc(soon ? soon.meta || '' : meta || '')}<span class="plc-sp"></span>${acts}${this._openShowHtml(it, 'plc-chip plc-act')}</div>${soon ? '' : umc}`
        : `${soon ? (soon.meta ? `<div class="plc-meta">${esc(soon.meta)}</div>` : '') : `${meta ? `<div class="plc-meta">${esc(meta)}</div>` : ''}${umc}`}`}
        ${it.progress ? `<div class="plc-bar-track"><div class="plc-bar-fill" style="width:${it.progress}%"></div></div>` : ''}${ends}
        ${summary ? `<div>${esc(summary)}</div>` : ''}
        ${it.cast?.length ? `<div class="plc-cast">${esc(it.cast.join(', '))}</div>` : ''}
        ${inline ? '' : `<div class="plc-meta plc-target">${this._canPick(it) ? `Play on ${this._pickChip()}` : ''}<span class="plc-sp"></span>${acts}</div>`}
        ${inline ? '' : `<div class="plc-btns">${playable ? `<button class="plc-btn main" data-play="${it.type === 'show' ? 'next' : 'play'}"><ha-icon icon="mdi:${this._target() === 'local' ? 'open-in-new' : 'play'}"></ha-icon>${this._target() === 'local' ? 'Open on this device' : `${esc(resume)} on ${esc(tvLabel(this._target()))}`}</button>
          ${it.type !== 'show' && (it.offset || it.watched) ? '<button class="plc-btn" data-play="restart"><ha-icon icon="mdi:restart"></ha-icon>Start over</button>' : ''}` : ''}
          ${moreEps ? `<button class="plc-btn plc-moreeps${this._v.moreEps ? ' on' : ''}" data-moreeps><ha-icon icon="mdi:format-list-numbered"></ha-icon>${this._v.moreEps ? 'Hide episodes' : 'More episodes'}</button>` : this._openShowHtml(it)}</div>`}
        ${moreEps && this._v.moreEps ? '<div class="plc-eps" data-eps><div class="plc-msg">Loading seasons…</div></div>' : ''}
        ${it.type === 'show' ? '<div class="plc-eps" data-eps><div class="plc-msg">Loading seasons…</div></div>' : ''}` })}</div>`;
    if (it.type === 'show') this._paintSeasons(it);
    if (moreEps && this._v.moreEps) this._paintMoreEps(it);
    if (key && !peek(key)) {
      try { await cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: base.key })); }
      catch { return; }
      if (this._v.detail === d) this._renderDetail();
    }
  },

  /** Open a title on this device: the Plex app on phones / tablets (falls back to Plex Web if it doesn't open), Plex Web on computers. */
  _openLocal(key) {
    const sid = String(this._conf?.server_id || '').replace(/[^A-Za-z0-9]/g, '');
    const k = String(key || '').replace(/[^0-9]/g, '');
    if (!sid || !k) return;
    const meta = encodeURIComponent(`/library/metadata/${k}`);
    const web = `https://app.plex.tv/desktop/#!/server/${sid}/details?key=${meta}`;
    const app = `plex://libraries/${sid}/unmatched/${meta}`;
    const pref = cfg(this._c, 'local_app');
    const ua = navigator.userAgent || '';
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) || !!window.externalApp || !!window.webkit?.messageHandlers?.getExternalAuth;
    if (pref === 'web' || (pref === 'auto' && !mobile)) { window.open(web, '_blank', 'noopener'); return; }
    let left = false;
    const away = () => { if (document.visibilityState === 'hidden') left = true; };
    document.addEventListener('visibilitychange', away);
    window.open(app, '_blank');
    setTimeout(() => {
      document.removeEventListener('visibilitychange', away);
      if (!left && pref === 'auto') window.open(web, '_blank', 'noopener');
    }, 2000);
  },

  /** The popup's target: a TV, or 'local' (this device). */
  _target() { return this._pickTv === 'local' ? 'local' : (this._pickTv || this._tv()); },

  /** Where Play goes: a chip that opens the target menu. Only for titles in the library (Coming Soon has nothing to play). */
  _canPick(it = this._detailItem) {
    if (cfg(this._c, 'lock') || !it?.key || it.umc || it.ev || !['movie', 'episode', 'show'].includes(it.type)) return false;
    return cfg(this._c, 'client_choice') === 'ask' || !!cfg(this._c, 'popup_target');
  },
  _pickHtml(it = this._detailItem) {
    return this._canPick(it) ? `<div class="plc-meta plc-target">Play on ${this._pickChip()}</div>` : '';
  },
  _pickChip() {
    const cur = this._target();
    const name = cur === 'local' ? 'This device' : tvLabel(cur);
    return `<button class="plc-chip plc-menuchip" data-pickmenu>${cur === 'local' ? '<ha-icon icon="mdi:cellphone-play"></ha-icon>' : this._indicator(cur, false)}<span class="plc-menuchip-n">${esc(name)}</span><ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`;
  },
  _pickMenu(anchor) {
    const cur = this._target();
    this._menu(anchor, 'Play on', [...this._tvs().map((t) => {
      const busy = realOn(this._hass, t);
      return { lead: `<span class="plc-menu-ind">${this._indicator(t, false)}</span>`, label: tvLabel(t), sub: busy ? 'Playing' : this._tvSub(t), on: t === cur,
        attr: `data-pickto="${esc(t.id)}"` };
    }), { icon: 'mdi:cellphone-play', label: 'This device', sub: 'Opens the Plex app or Plex Web', on: cur === 'local', attr: 'data-pickto="local"' }]);
  },

  /** An episode's pane: its show's seasons and episodes below it (More episodes), on the episode's own season. */
  async _paintMoreEps(ep) {
    const tv = this._tv(), key = `item:${tv.id}:${ep.show_key}`;
    let show = peek(key);
    if (!show) {
      try { show = await cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: ep.show_key })); } catch (e) {
        const box = this._root.querySelector('[data-eps]'); if (box) box.innerHTML = `<div class="plc-msg">${esc(e?.message || String(e))}</div>`; return;
      }
    }
    if (this._v.moreEps !== ep.key || !show?.seasons) return;
    const own = show.seasons.find((x) => x.key === ep.season_key) || show.seasons.find((x) => Number(x.index) === Number(ep.season))
      || show.seasons.find((x) => (x.title || '').replace(/\D+/g, '') === String(ep.season));
    if (own && !this._v.seasonPicked) this._v.season = own.key;
    this._paintSeasons(show);
  },
  async _paintSeasons(show) {
    const box = this._root.querySelector('[data-eps]');
    if (!box || !show.seasons) return;
    const pick = show.seasons.find((s) => s.key === this._v.season) || show.seasons.find((s) => show.next && s.key === show.next.season_key) || show.seasons[0];
    this._v.season = pick.key;
    const seen = (x) => (x.watched ? ' ✓' : x.watched_episodes ? ` · ${x.watched_episodes}/${x.episodes}` : '');
    this._seasonsOf = show.seasons;
    const chip = `<button class="plc-chip plc-menuchip plc-seasonpick" data-seasonmenu title="Pick a season"><ha-icon icon="mdi:layers-outline"></ha-icon><span class="plc-menuchip-n">${esc(pick.title)}${esc(seen(pick))}</span>${show.seasons.length > 1 ? '<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>' : ''}</button>`;
    const row = this._root.querySelector('.plc-detail .plc-target, .plc-npfull .plc-target');
    this._root.querySelectorAll('.plc-seasonpick').forEach((n) => n.remove());
    if (row && row.closest('.plc-detail-body') === box.closest('.plc-detail-body')) row.insertAdjacentHTML('beforeend', chip);
    box.innerHTML = `${row ? '' : `<div class="plc-seasons">${chip}</div>`}<div data-eplist><div class="plc-msg">Loading episodes…</div></div>`;
    const tv = this._tv(), key = `item:${tv.id}:${pick.key}`;
    let season;
    try { season = await cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: pick.key })); }
    catch (e) { box.querySelector('[data-eplist]').innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; return; }
    const list = box.querySelector('[data-eplist]');
    if (!list?.isConnected) return;
    const eps = season.episodes || [];
    this._lists.set('eps', eps);
    const nextKey = show.next?.key;
    const curKey = this._detailItem?.type === 'episode' ? this._detailItem.key : null;
    list.innerHTML = eps.map((e, i) => `<div class="plc-ep${e.key === nextKey ? ' next' : ''}${e.watched ? ' seen' : ''}${e.key === curKey ? ' cur' : ''}">
      <button class="plc-ep-img" data-qplay="eps|${i}" data-direct title="${e.offset ? `Resume ${fmtTime(e.offset)}` : 'Play'}"${lazyBg(e.still)}>
        <ha-icon icon="mdi:play"></ha-icon>${e.progress ? `<div class="plc-prog"><div style="width:${Math.min(100, Number(e.progress))}%"></div></div>` : ''}${e.watched ? '<span class="plc-watched" title="Watched"><ha-icon icon="mdi:check"></ha-icon></span>' : ''}</button>
      <div class="plc-ep-txt" data-epinfo="${i}" role="button" tabindex="0" title="Show this episode's details"><div class="plc-t">${e.episode != null ? `${e.episode}. ` : ''}${esc(e.title)}</div>
        <div class="plc-s">${esc([e.duration ? fmtTime(e.duration) : '', e.offset ? `${fmtTime(e.offset)} watched` : '', e.key === nextKey ? 'Up next' : ''].filter(Boolean).join(' · '))}</div>
        ${e.summary ? `<div class="plc-lrow-sum">${esc(e.summary)}</div>` : ''}</div>
      ${e.offset || e.watched ? `<button class="plc-icon-btn" data-qrestart="eps|${i}" title="Start over"><ha-icon icon="mdi:restart"></ha-icon></button>` : '<span class="plc-icon-gap"></span>'}</div>`).join('') || '<div class="plc-msg">No episodes.</div>';
    const cur = list.querySelector('.plc-ep.cur');   // the episode shown above: in view in the list
    if (cur) list.scrollTop = Math.max(0, cur.offsetTop - list.offsetTop - 8);
  },

  // ---- play

  /** Before anything plays on a TV whose room is off: ask (or let the activity pick be the question), the same for
   *  Play, Resume, Start over and trailers. Resolves null when cancelled, else { activity, room } (room: the Easy AV
   *  Control room Plex Center will turn on first). */
  async _powerFirst(tv, what, opts = {}) {
    // the TV's own Room power off: ask before turning the room on
    if (tv.power_entity && !opts.confirmed) {
      const st = this._hass?.states?.[tv.power_entity];
      if (st && st.state !== String(tv.power_on || 'on') && !(await this._askPower(tvLabel(tv), what, opts.yes))) return null;
    }
    // Easy AV Control: the room off → ask, then Plex Center turns it on first (which activity: asked when several use this TV)
    let activity = opts.activity, room = null;
    const info = !tv.power_entity && !tv.status_entity ? await this._avInfoFor(tv.id) : null;
    if (info?.room && info.play_turns_on !== false) {
      const page = tv.id === this._tv()?.id, st = page ? this._avState() : null;
      const on = st === 'active' && info.activities.some((a) => a.id === this._avView?.activity);
      if (!on) {
        if (activity === undefined && st && st !== 'starting' && info.activities.length > 1) {
          activity = await this._avPick(info, `${info.name} is off. Power on with…`);   // the pick is the confirmation
          if (activity === undefined) return null;
        } else if (!opts.confirmed && st !== 'starting' && !(await this._askPower(info.name, what, opts.yes))) return null;
        room = info;
        if (page) { this._v.avOpen = true; this._v.avHidden = null; this._avOnView(this._avView); }
      }
    }
    return { activity, room };
  },

  async _play(it, mode, opts = {}) {
    const tv = opts.tv || this._target();
    if (!tv || !it?.key) return;
    if (tv === 'local') { this._openLocal(it.type === 'episode' ? it.key : it.key); return; }
    const what = it.type === 'episode' ? `${it.show || ''} S${it.season}E${it.episode}` : (it.show || it.title);
    const go = await this._powerFirst(tv, what, opts);
    if (!go) return;
    const { activity, room } = go;
    if (room) this._avPlayItem = { it, mode, activity, tv: tv.id };
    this._toast(room ? `Turning on ${room.name}, then playing ${what}…` : `${mode === 'restart' ? 'Starting over' : 'Playing'} ${what} on ${tvLabel(tv)}…`);
    if (!room && cfg(this._c, 'after_play') === 'nowplaying') this._showPlaying(tv);
    const stop = this._roomWatch(tv);
    try {
      await this._hass.callService('plex_center', 'play', { tv: tv.id, key: String(it.key), mode, ...(activity ? { activity } : {}) });
      if (room && cfg(this._c, 'after_play') === 'nowplaying') this._showPlaying(tv);
    }
    catch (e) { this._toast(`Could not start: ${e?.message || e}`); }
    finally { stop(); }
  },
  /** "The Theater is off: power on and start …?" Resolves true for Power on and play, false for Cancel. */
  _askPower(name, what, yes = 'Power on and play') {
    return this._ask({ icon: 'mdi:power', title: `${name} is off`, text: `Power on ${name} and start ${what}?`, yes });
  },
  _ask({ icon, title, text, yes, no = 'Cancel' }) {
    this._askEnd(false);
    return new Promise((resolve) => {
      this._askDone = resolve;
      this._root.querySelector('.plc-sheet-slot').insertAdjacentHTML('afterend', `<div class="plc-ask" data-askno><div class="plc-ask-in" role="alertdialog" aria-label="${esc(title)}">
        <ha-icon icon="${esc(icon)}"></ha-icon><b>${esc(title)}</b><p>${esc(text)}</p>
        <div class="plc-btns"><button class="plc-btn" data-askno>${esc(no)}</button><button class="plc-btn main" data-askyes>${esc(yes)}</button></div></div></div>`);
      this._root.querySelector('[data-askyes]')?.focus?.({ preventScroll: true });
    });
  },
  _askEnd(v) {
    this._root?.querySelector('.plc-ask')?.remove();
    const d = this._askDone; this._askDone = null; d?.(v);
  },
  /** While a TV's room (theater) starts, show its progress ("Theater: starting · 3 / 7"). Returns a stop function. */
  _roomWatch(tv) {
    if (!tv?.status_entity || roomReady(this._hass, tv)) return () => {};
    let last = '';
    const tick = () => {
      if (roomReady(this._hass, tv)) return;
      const p = roomProgress(this._hass, tv);
      if (p && p !== last) { last = p; this._toast(`${tvLabel(tv)}: ${p}`); }
    };
    const t = setInterval(tick, 1500);
    return () => clearInterval(t);
  },

  /** Mark a title watched / unwatched for the TV's Plex user, after a confirmation. */
  _markWatched(it, watched, holdKey = 'hold_mark_ms') {
    const tv = this._tv();
    if (!it?.key || !tv) return;
    const what = it.type === 'episode' ? `${it.show || ''} S${it.season}E${it.episode}` : it.type === 'show' ? `every episode of ${it.show || it.title}` : (it.show || it.title);
    // held for the set time = confirmed; with no hold (0), ask
    if (!(Number(cfg(this._c, holdKey)) > 0) && !window.confirm(`Mark “${what}” as ${watched ? 'watched' : 'unwatched'} for ${tvLabel(tv)}?`)) return;
    const key = String(it.key);
    this._hass.callService('plex_center', 'mark', { tv: tv.id, key, watched }).then(() => {
      for (const k of [...CACHE.keys()]) if (/^(items|hubs|item|phub|search):/.test(k) && k.includes(`:${tv.id}:`) || k === `hubs:${tv.id}`) CACHE.delete(k);
      // shown at once: every copy of it on the card (rows, grid, details), before Plex is asked again
      if (it.type !== 'show') {
        for (const list of this._lists.values()) for (const x of list || []) if (String(x?.key) === key) Object.assign(x, { watched, ...(watched ? { offset: 0, progress: 0 } : {}) });
        if (this._detailItem && String(this._detailItem.key) === key) this._detailItem.watched = watched;
      }
      this._toast(it.type === 'show' ? (watched ? 'Marked every episode as watched' : 'Marked every episode as unwatched') : watched ? 'Marked as watched' : 'Marked as unwatched');
      if (this._v.detail) this._renderDetail();
      this._v.hero = 0;
      if (this._v.tab === 'home') this._renderMain();
      // did Plex keep it? (it answers the mark before every reader sees it): ask again a moment later
      if (it.type !== 'show') {
        setTimeout(() => ws(this._hass, 'item', { tv: tv.id, key }).then((fresh) => {
          if (fresh && !!fresh.watched !== !!watched) this._toast(`Plex still has it as ${fresh.watched ? 'watched' : 'not watched'} for ${tvLabel(tv)}. See Plex Center's log.`);
        }).catch(() => {}), 2000);
      }
    }).catch((err) => this._toast(`Mark: ${err?.message || err}`));
  },

  /** After starting a title: close the popup / details and show Now playing for that TV (full screen on phones). */
  _showPlaying(tv) {
    clearTimeout(this._popTimer);
    if (this._root.querySelector('.plc-sheet')) this._closeSheet(true);
    this._v.detail = null;
    this._root.querySelectorAll('.plc-tile.sel').forEach((n) => n.classList.remove('sel'));
    if (tv && tv !== 'local' && tv.id !== this._tv()?.id) { this._v.tv = tv.id; try { localStorage.setItem(`plc-tv:${this._key}`, tv.id); } catch { /* */ } this._renderTop(); }
    this._pickTv = null;
    if (tv && tv !== 'local') this._v.npOpen = tv.id;
    if (!this._panelVisible()) { this._v.npFull = true; this._npFullAt = Date.now(); }
    this._renderDetail(); this._renderNP(true);
  },

  /** The Cycle chip: turns the section's scrolling / fading on and off. */
  /** A Movies / TV chip in a section's header: its icon and / or label (Home settings). */
  _kindChip(id, v, n, on) {
    const lbl = !!cfg(this._c, 'kind_chip_label'), ic = !!cfg(this._c, 'kind_chip_icon') || !lbl;
    return `<span class="plc-chip plc-kchip${on ? ' on' : ''}${lbl ? '' : ' icononly'}" role="button" aria-pressed="${!!on}" title="${n}" data-seckind="${esc(id)}|${v}">${ic ? `<ha-icon icon="mdi:${v === 'movie' ? 'movie-open-outline' : 'television-classic'}"></ha-icon>` : ''}${lbl ? n : ''}</span>`;
  },
  _cycleChip(id, st) {
    const on = st.auto !== 'off';
    const lbl = !!cfg(this._c, 'cycle_chip_label'), ic = !!cfg(this._c, 'cycle_chip_icon') || !lbl;
    return `<span class="plc-chip plc-cycle${on ? ' on' : ''}${lbl ? '' : ' icononly'}" role="button" tabindex="0" data-cycle="${esc(id)}" aria-pressed="${on}" title="${on ? 'Cycling: tap to stop' : `Cycle (${st.cycle_mode === 'fade' ? 'fade' : 'scroll'}): tap to start`}">${ic ? `<ha-icon icon="mdi:${st.cycle_mode === 'fade' ? 'animation-play-outline' : 'arrow-left-right'}"></ha-icon>` : ''}${lbl ? 'Cycle' : ''}</span>`;
  },
  /** View all: every item of a section in a popup grid. */
  _viewAll(id) {
    const items = this._full?.[id] || this._lists.get(id) || [];
    if (!items.length) return;
    this._lists.set(`va:${id}`, items);
    const title = homeSections(this._c).find(([x]) => x === id)?.[1] || 'All';
    this._sheet(`<div class="plc-detail-body plc-vasheet"><div class="plc-fpanel-h"><h2 class="plc-big">${esc(title)} <span class="n">${items.length}</span></h2><span class="plc-sp"></span>
      <button class="plc-btn" data-close-sheet>Close</button></div><div class="plc-grid">${items.map((it, i) => this._tile(it, `va:${id}`, i)).join('')}</div></div>`, null, false, 'fit');
  },

  /** The one info card for a title (details panel and the Calendar's quick look): fanart with the eyebrow, title,
   *  episode line, rating, runtime and badges over it, then the body. o: { art, poster, close, eyebrow: [text, icon, color],
   *  title, sub, rating: [html…], runtime, badges: [], status: html, cls, body } */
  _infoHtml(o) {
    const [eb, ic, col] = o.eyebrow || [];
    const facts = [o.se ? `<span class="plc-info-se">${esc(o.se)}</span>` : '', ...(o.rating || []), o.runtime ? `<span class="plc-fact"><ha-icon icon="mdi:clock-outline"></ha-icon>${esc(o.runtime)}</span>` : '',
      ...(o.badges || []).map((b) => `<span class="plc-av">${esc(b)}</span>`)].filter(Boolean).join('');
    return `<div class="plc-info${o.cls ? ` ${o.cls}` : ''}"><div class="plc-detail-img plc-info-art${o.art ? '' : ' noart'}"${o.art ? ` style="background-image:url('${cssUrl(o.art)}')"` : ''}>
        <button class="plc-icon-btn plc-detail-close" ${o.close} title="Close"><ha-icon icon="mdi:close"></ha-icon></button>${o.overlay || ''}
        <div class="plc-detail-head">${o.poster ? `<div class="plc-detail-poster" style="background-image:url('${cssUrl(o.poster)}')"></div>` : ''}
          <div class="plc-detail-ttl">${eb ? `<div class="plc-eyebrow"${col ? ` style="color:${col}"` : ''}>${ic ? `<ha-icon icon="${esc(ic)}"></ha-icon> ` : ''}${esc(eb)}</div>` : ''}
            <h2 class="plc-big">${esc(o.title || '')}</h2>${o.sub ? `<div class="plc-info-sub">${esc(o.sub)}</div>` : ''}
            ${facts ? `<div class="plc-rates">${facts}</div>` : ''}</div>${o.status ? `<div class="plc-cal-chips plc-info-status">${o.status}</div>` : ''}</div></div>
      <div class="plc-detail-body">${o.body || ''}</div></div>`;
  },
  /** The card's head fields for a Plex title (eyebrow, title, episode line, rating, runtime, badges). */
  _infoHead(it, eyebrowText = null) {
    const isEp = it.type === 'episode';
    const kind = isEp ? 'Episode' : it.type === 'show' ? 'TV show' : 'Movie';
    return { art: it.art || it.still || it.poster, poster: it.poster, eyebrow: [eyebrowText || kind],
      title: isEp ? (it.show || it.title) : (it.show || it.title), sub: isEp && it.show ? it.title : '', se: isEp && it.season != null ? `S${it.season} · E${it.episode}` : '',
      rating: this._ratingPills(it), runtime: it.duration ? fmtRun(it.duration) : '', badges: it.badges };
  },
  /** Rating pills: every source Plex has (TMDB / IMDb / Rotten Tomatoes), else the audience ★. */
  _ratingPills(it) {
    const out = (it.ratings || []).map((r) => (r.source === 'Rotten Tomatoes'
      ? `<span class="plc-rate big" title="Rotten Tomatoes ${r.kind}">${r.kind === 'audience' ? '🍿' : r.fresh ? '🍅' : '🤢'} ${Math.round(r.value * 10)}%</span>`
      : `<span class="plc-rate big" title="${esc(r.source)} ${r.kind}"><b>${esc(r.source)}</b> ${Number(r.value).toFixed(1)}</span>`));
    if (!out.length && it.rating) out.push(`<span class="plc-rate big" title="Rating"><b>★</b> ${Number(it.rating).toFixed(1)}</span>`);
    return out;
  },

  /** "Open show" for an episode (or season): jumps to the show's details. */
  _openShowHtml(it, cls = 'plc-btn') {
    if (!it || (it.type !== 'episode' && it.type !== 'season')) return '';
    const name = it.show || (it.umc || it.lines ? it.title : '');
    if (!it.show_key && !name) return '';
    return `<button class="${cls} plc-openshow" data-openshow="${esc(it.show_key || '')}" data-showtitle="${esc(name || '')}"><ha-icon icon="mdi:television-classic"></ha-icon>Open show</button>`;
  },
  async _openShow(key, title) {
    if (!key) {   // not linked to Plex yet (Coming Soon): find the show by its name
      const low = (x) => String(x || '').trim().toLowerCase();
      try {
        const res = await ws(this._hass, 'search', { tv: this._tv()?.id, query: title, limit: 10 });
        const shows = (res || []).flatMap((g) => g.items || []).filter((x) => x.type === 'show');
        key = (shows.find((x) => low(x.title) === low(title)) || shows[0])?.key;
      } catch { key = null; }
      if (!key) { this._toast(`${title || 'This show'} isn't in Plex yet`); return; }
    }
    if (this._root.querySelector('.plc-sheet')) this._closeSheet(true);
    if (this._v.npFull) { this._v.npFull = false; this._renderNP(true); }
    this._lists.set('openshow', [{ key: String(key), type: 'show', title: title || '' }]);
    this._openDetail({ list: 'openshow', i: 0 });
  },

  /** A ▶ tap: in-progress titles ask Resume / Start over; "ask each time" asks for the TV; a show plays its next episode. */
  _quickPlay(r, direct) {
    const it = r.item;
    if (!it) return;
    if (cfg(this._c, 'client_choice') === 'ask' && this._tvs().length > 1 && !direct && !cfg(this._c, 'lock')) { this._openDetail(r); return; }
    if (it.offset && !direct) {
      this._pickTv = null;
      this._sheet(this._infoHtml({ ...this._infoHead(it), cls: 'plc-cq', close: 'data-close-sheet',
        body: `${it.progress ? `<div class="plc-bar-track"><div class="plc-bar-fill" style="width:${it.progress}%"></div></div>` : ''}
        <div class="plc-meta">${esc(`${fmtTime(it.offset)} watched${it.duration ? ` · ${fmtTime(Math.max(0, it.duration - it.offset))} left` : ''}`)}</div>
        ${this._pickHtml(it) || `<div class="plc-meta plc-target">Play on <b>${esc(tvLabel(this._tv()))}</b></div>`}
        <div class="plc-btns"><button class="plc-btn main" data-sheetplay="play"><ha-icon icon="mdi:play"></ha-icon>Resume ${fmtTime(it.offset)}</button>
        <button class="plc-btn" data-sheetplay="restart"><ha-icon icon="mdi:restart"></ha-icon>Start over</button>
        ${this._openShowHtml(it)}<button class="plc-btn" data-close-sheet>Cancel</button></div>` }), it);
      return;
    }
    this._play(it, it.type === 'show' ? 'next' : 'play');
  },

  _openDetail(r) {
    this._v.detail = { list: r.list, i: r.i }; this._v.season = null; this._pickTv = null;
    this._detailItem = null;
    this._root.querySelectorAll('.plc-tile.sel').forEach((n) => n.classList.remove('sel'));
    this._renderDetail();
  },

  _sheet(html, item = null, autoClose = true, cls = '') {
    this._sheetItem = item;
    this._root.querySelector('.plc-sheet-slot').innerHTML = `<div class="plc-sheet${cls ? ` ${cls}` : ''}" data-close-sheet><div class="plc-sheet-in">${html}</div></div>`;
    this._sheetAuto = autoClose;
    this._armPopup();
  },
  _closeSheet(keepTarget = false) {
    clearInterval(this._count); clearTimeout(this._popTimer);
    this._root.querySelector('.plc-sheet-slot').innerHTML = ''; this._sheetItem = null;
    if (!keepTarget) this._pickTv = null;
    this._armPopup();
  },

  /** Popups close by themselves after popup_timeout seconds without a press (0 = never). Pressing anything in one restarts the time. */
  _armPopup() {
    clearTimeout(this._popTimer);
    const secs = Number(cfg(this._c, 'popup_timeout')) || 0;
    if (!secs || !this._root) return;
    const sheet = this._root.querySelector('.plc-sheet');
    const detailPopup = this._phone && this._v.detail;
    if (!(sheet && this._sheetAuto) && !detailPopup) return;
    this._popTimer = setTimeout(() => {
      if (this._root.querySelector('.plc-sheet') && this._sheetAuto) { this._closeSheet(); return; }
      if (this._phone && this._v.detail) { this._v.detail = null; this._pickTv = null; this._renderDetail(); }
    }, secs * 1000);
  },

  /** A trailer on the popup's target. TV: Plex's own trailer in Plex, else the YouTube trailer (or a YouTube search) in
   * the TV's YouTube app. This device: the YouTube trailer in the card, else YouTube / Plex Web in a new tab. */
  _playTrailer(it) {
    if (!it) return;
    const tgt = this._target();
    const search = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${it.show || it.title} ${it.year || ''} trailer`.replace(/\s+/g, ' ').trim())}`;
    if (tgt === 'local') {
      if (it.trailer) { this._trailer(it.trailer); return; }
      if (it.trailer_key && it.key) { this._openLocal(it.key); return; }
      window.open(search, '_blank', 'noopener');
      return;
    }
    if (!tgt) return;
    const name = it.show || it.title || '';
    (async () => {
      const go = await this._powerFirst(tgt, `the ${name ? `${name} ` : ''}trailer`, { yes: 'Power on and play the trailer' });
      if (!go) return;
      const { activity, room } = go;
      this._toast(room ? `Turning on ${room.name}, then playing the trailer…` : `Playing the trailer on ${tvLabel(tgt)}…`);
      const data = it.trailer_key ? { key: String(it.key) } : { url: it.trailer || search };
      const stop = this._roomWatch(tgt);
      try { await this._hass.callService('plex_center', 'play_trailer', { tv: tgt.id, ...data, ...(activity ? { activity } : {}), ...(name ? { title: name } : {}) }); }
      catch (err) { this._toast(`Trailer: ${err?.message || err}`); }
      finally { stop(); }
    })();
  },

  _trailer(url) {
    const m = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/.exec(String(url || ''));
    if (!m) { window.open(url, '_blank', 'noopener'); return; }
    this._sheet(`<iframe class="plc-frame" src="https://www.youtube.com/embed/${m[1]}?autoplay=1" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>
      <div class="plc-btns" style="padding:0 14px"><a class="plc-btn" href="https://www.youtube.com/watch?v=${m[1]}" target="_blank" rel="noopener">Open in YouTube</a>
      <button class="plc-btn" data-close-sheet>Close</button></div>`, null, false);
  },

  /** Surprise me: a random pick in a popup. The countdown (on by default, 10 s) picks again when it ends, until
   *  cancelled; it never plays anything. Only Play now plays. The room's power is never touched here. */
  async _surprise() {
    const lib = this._libKey() || this._libraries()[0]?.key;
    if (!lib) return;
    const before = this._sheetItem?.key;
    let it;
    try {
      it = await ws(this._hass, 'random', { tv: this._tv().id, library: lib });
      if (it && before != null && String(it.key) === String(before)) it = (await ws(this._hass, 'random', { tv: this._tv().id, library: lib })) || it;   // not the same one twice
    } catch (e) { this._toast(e?.message || e); return; }
    if (!it) { this._toast('Nothing to pick from.'); return; }
    const TOTAL = Math.max(3, Number(cfg(this._c, 'surprise_countdown_s')) || 10) * 1000, C = 2 * Math.PI * 26;
    const countdown = cfg(this._c, 'surprise_countdown') !== false;
    let left = TOTAL;
    const ring = !countdown ? '' : `<button class="plc-ring" data-surprisecancel title="Cancel the countdown (it picks something else when it ends)"><svg viewBox="0 0 60 60"><circle class="bg" cx="30" cy="30" r="26"></circle>
      <circle class="fg" cx="30" cy="30" r="26" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="0"></circle></svg><span class="plc-ring-t"><span class="plc-ring-n">${TOTAL / 1000}</span><span class="plc-ring-c">Cancel</span></span></button>`;
    const paint = () => this._sheet(this._infoHtml({ ...this._infoHead(it, `Surprise · ${it.type === 'show' ? 'TV show' : it.type === 'episode' ? 'Episode' : 'Movie'}`), cls: 'plc-cq', close: 'data-close-sheet', overlay: ring,
      body: `<div class="plc-meta">${esc([it.year, it.content_rating, (it.genres || []).join(', ')].filter(Boolean).join(' · '))}</div>
      ${it.summary ? `<div>${esc(it.summary)}</div>` : ''}
      <div class="plc-btns"><button class="plc-btn main" data-sheetplay="play"><ha-icon icon="mdi:play"></ha-icon>Play now</button>
      <button class="plc-btn" data-surprise><ha-icon icon="mdi:auto-fix"></ha-icon>Find New Surprise</button></div>` }), it, false);
    paint();
    clearInterval(this._count);
    if (!countdown) return;
    const TICK = 100;
    this._count = setInterval(() => {
      const r = this._root.querySelector('.plc-ring');
      if (!r) { clearInterval(this._count); return; }
      left -= TICK;
      if (left <= 0) { clearInterval(this._count); this._surprise(); return; }   // a new pick, never a play
      r.querySelector('.fg').setAttribute('stroke-dashoffset', (C * (1 - left / TOTAL)).toFixed(2));
      r.querySelector('.plc-ring-n').textContent = Math.ceil(left / 1000);
    }, TICK);
  },

  // ---- now playing: side panel and full screen

  _renderNP(force = false) {
    // a finger on Now playing: redraw after it lifts (a redraw between down and up loses the tap)
    if (this._npPress && Date.now() - this._npPress < 15000) { this._npLater = true; return; }
    if (this._avRender()) return;
    const tv = this._tv();
    const np = nowPlaying(this._hass, tv, this._c);
    const mode = this._npMode();
    // auto close: Now playing was showing this TV's playback, and now nothing plays or is paused (and no resume to offer)
    const idle = !!np && !np.live && !this._resumeFor(tv);
    if (!idle) { if (np?.live) this._npKept = null; this._npCloseStop(); }
    else if (cfg(this._c, 'np_auto_close') && this._npShown === tv?.id && !this._npEnd && this._npKept !== tv?.id && this._v.npForce !== tv?.id) this._npCloseStart(tv, np);
    const hold = idle && (this._npEnd?.tv === tv?.id || (this._npKept === tv?.id && this._npShown === tv?.id));   // keep it up while counting / kept
    const panel = mode === 'panel' && (this._panelVisible(np) || (hold && !!np && this._v.npHidden !== `${np.tv?.id}|${np.title}`));
    const dup = this._v.tab === 'home' && watchOn(this._c, 'home') && !!this._sessionFor(tv);
    if (np?.live) this._npLiveAt = Date.now();
    else if (this._v.npFull && !this._resumeFor(tv) && this._v.npForce !== tv?.id && Date.now() - (this._npFullAt || 0) > 90000) this._v.npFull = false;   // playback ended: don't pop up next time
    const vst = tv?.pipup && this._hass.states[tv.pipup];
    const s = JSON.stringify([this._v.tab, dup, this._v.npFull, mode, panel, hold, !!this._npEnd, JSON.stringify(this._resumeFor(tv)), tv && this._resumeFor(tv) && this._resumeArt(tv, this._resumeFor(tv)), np && [np.live, np.title, np.sub, np.art, np.st.state], vst?.attributes?.volume_level, vst?.attributes?.is_volume_muted, this._phone,
      this._tvs().map((t) => [t.id, realOn(this._hass, t)]), tv?.route]);
    if (!force && this._npSig === s) return;
    this._npSig = s;
    this._root.classList.toggle('side', !!panel);
    this._root.classList.toggle('fit', !!panel && !!cfg(this._c, 'fit_screen'));
    const side = this._root.querySelector('.plc-side');
    side.hidden = !panel;
    const wasPanel = this._root.dataset.panel === '1';
    { const h = panel ? `<div class="plc-phead"></div>${this._panelHtml(np)}` : ''; if (side._h !== h) { side._h = h; side.innerHTML = h; } }   // the same: left alone
    this._root.dataset.panel = panel ? '1' : '0';
    if (panel || wasPanel) this._renderTop();
    const full = this._root.querySelector('.plc-npfull-slot');
    const fullOn = this._v.npFull && (np?.live || this._resumeFor(tv) || hold || (!!np && this._v.npForce === tv?.id));
    if (full) { const h = fullOn ? `<div class="plc-npfull">${this._panelHtml(np)}</div>` : ''; if (full._h !== h) { full._h = h; full.innerHTML = h; } }
    this._npShown = (panel || fullOn) && tv ? tv.id : null;
    if (this._npEnd) for (const art of this._root.querySelectorAll('.plc-side .plc-side-art, .plc-npfull .plc-side-art')) art.insertAdjacentHTML('beforeend', this._npRing());
    this._progress();
    this._rmAuto();
    if (this._v.remote) this._renderRemote();
  },
  // ---------------------------------------------------------------- Easy AV Control: the TV's room
  /** The page TV's room and the activities that use the TV (from the integration), asked again after a minute. */
  _avFetch(force = false) {
    const tv = this._tv();
    if (!tv || !this._hass) return;
    const hit = this._avInfo?.[tv.id];
    if (!force && hit && Date.now() - hit.ts < 60000) { this._avSync(); return; }
    (this._avInfo ||= {})[tv.id] = { ...(hit || {}), ts: Date.now() };
    // shared by every card on the page (and a recreated one): asked again after a minute
    cached(this._hass, `av:${tv.id}`, 60000, () => ws(this._hass, 'av', { tv: tv.id }).catch(() => null), { force }).then((r) => {
      if (!r) return;
      const same = JSON.stringify(this._avInfo[tv.id]?.activities) === JSON.stringify(r.activities) && this._avInfo[tv.id]?.room === r.room;
      this._avInfo[tv.id] = { ...r, ts: Date.now() };
      this._avSync(); if (!same) this._renderTop();
    }).catch(() => {});
  },
  _avRoom() { const i = this._avInfo?.[this._tv()?.id]; return i?.room && i.activities?.length ? i : null; },
  /** Any TV's room (Play on another TV than the page's). */
  async _avInfoFor(id) {
    const hit = this._avInfo?.[id];
    if (hit?.available !== undefined) return hit.room && hit.activities?.length ? hit : null;
    const r = await cached(this._hass, `av:${id}`, 60000, () => ws(this._hass, 'av', { tv: id }).catch(() => null)).catch(() => null);
    if (r) (this._avInfo ||= {})[id] = { ...r, ts: Date.now() };
    return r?.room && r.activities?.length ? r : null;
  },
  /** Which activity (a menu like the TV picker's): resolves with its id, or undefined when the menu closes. */
  _avPick(info, title) {
    return new Promise((resolve) => {
      this._avPickDone = resolve;
      const anchor = this._root.querySelector('[data-avbtn]') || this._root.querySelector('.plc-top') || this._root;
      this._menu(anchor, title, info.activities.map((a) => ({ icon: a.icon || 'mdi:play', label: a.name, attr: `data-avpick="${esc(a.id)}"` })));
    });
  },
  /** Follow the room live (Easy AV Control's own subscription: state, step, error, cooling). */
  _avSync() {
    const r = this._avRoom(), key = r ? `${r.entry_id}/${r.room}` : null;
    if (this._avSub?.key === key) return;
    const old = this._avSub; this._avSub = null; this._avView = null; this._avStates = null;
    old?.unsub?.then?.((u) => { if (typeof u === 'function') u(); }).catch?.(() => {});
    clearInterval(this._avPoll);
    if (!key) { this._avBar(); return; }
    const conn = this._hass?.connection;
    if (!conn?.subscribeMessage) return;
    const sub = { key };
    this._avSub = sub;
    sub.unsub = Promise.resolve(conn.subscribeMessage((v) => { if (this._avSub === sub) this._avOnView(v); },
      { type: 'easy_av_control/control/subscribe', room: r.room, entry_id: r.entry_id })).catch(() => null);
  },
  _avOnView(v) {
    const prev = this._avView;
    this._avView = v || null;
    if (prev?.state !== v?.state || prev?.activity !== v?.activity) {
      this._v.avHidden = null;
      if (v?.state === 'active' || v?.state === 'idle') this._avPending = null;
      if (v?.state === 'active') this._avPlayItem = null;
      if (v?.state === 'idle' || v?.state === 'active') this._v.avOpen = false;
      this._renderTop();
    }
    const want = this._avShown();
    clearInterval(this._avPoll);
    if (want) { this._avPollNow(); this._avPoll = setInterval(whenShown(() => this._avPollNow()), 2000); }
    this._npSig = null; this._renderNP(true); this._avBar();
  },
  /** Each device's state now (for the rows), while the flow shows. */
  _avPollNow() {
    const r = this._avRoom();
    if (!r || !this._hass?.callWS) return;
    this._hass.callWS({ type: 'easy_av_control/control/states', room: r.room, entry_id: r.entry_id })
      .then((st) => { this._avStates = st || {}; this._avPaint(); }).catch(() => {});
    const tv = this._tv();
    if (tv) ws(this._hass, 'av_pending', { tv: tv.id }).then((p) => { this._avPending = p?.pending || null; this._avPaint(); }).catch(() => {});
  },
  _avState() { return this._avView?.state || 'idle'; },
  /** The flow shows in the Now playing area: while the room starts (unless something already plays), stops or has
   *  failed, or when opened from the button; not after ✕ until the room changes. */
  _avShown() {
    const v = this._avView, r = this._avRoom();
    if (!v || !r) return false;
    if (this._v.avHidden === `${v.state}|${v.activity}`) return false;
    if (this._v.avOpen || this._v.avFull) return true;
    const np = nowPlaying(this._hass, this._tv(), this._c);
    return v.state === 'stopping' || v.state === 'error' || (v.state === 'starting' && !np?.live);
  },
  _avRender() {
    const side = this._root?.querySelector('.plc-side');
    if (!side) return false;
    const show = this._avShown(), tablet = this._npMode() === 'panel' && !this._phone;
    if (!show || (!tablet && !this._v.avFull)) {
      if (this._avDrawn) { this._avDrawn = false; this._npSig = null; side.innerHTML = ''; side._h = ''; const full = this._root.querySelector('.plc-npfull-slot'); if (full) { full.innerHTML = ''; full._h = ''; } }
      return false;
    }
    this._avDrawn = true;
    if (tablet) {
      this._root.classList.toggle('side', true);
      side.hidden = false;
      if (!side.querySelector('.plc-avflow')) { side.innerHTML = `<div class="plc-phead"></div><div class="plc-avflow" data-avflow></div>`; side._h = null; this._root.dataset.panel = '1'; this._renderTop(); }
    } else {
      const full = this._root.querySelector('.plc-npfull-slot');
      if (full && !full.querySelector('.plc-avflow')) { full.innerHTML = '<div class="plc-npfull"><div class="plc-avflow" data-avflow></div></div>'; full._h = null; }
    }
    this._avPaint();
    return true;
  },
  /** The flow: activity, step bar, what it's doing, a row per device, error / warnings, and the buttons. */
  _avPaint() {
    const box = this._root?.querySelector('[data-avflow]'), v = this._avView, r = this._avRoom();
    if (!box || !v || !r) return;
    const act = r.activities.find((a) => a.id === v.activity) || null;
    const [step, total] = Array.isArray(v.progress) ? v.progress : [0, 0];
    const word = { idle: 'Off', starting: 'Starting', active: 'On', stopping: 'Turning off', error: 'Failed' }[v.state] || v.state;
    const cur = v.current || null, until = cur?.until ? Math.max(0, Math.round((Date.parse(cur.until) - Date.now()) / 1000)) : null;
    const doing = cur ? `${AV_DOING[cur.kind] || cur.kind}${cur.name ? ` · ${cur.name}` : ''}${until ? ` (${until} s)` : ''}` : '';
    const cooling = (v.cooling || []).map((c) => (c.names || []).join(', ')).filter(Boolean);
    const rows = (act?.devices || []).map((d) => {
      const g = this._avStates?.[d.id]?.group, val = this._avStates?.[d.id]?.value;
      const busy = cur?.device === d.id;
      const cool = (v.cooling || []).some((c) => (c.names || []).includes(d.name));
      const [cls, icon, text] = busy ? ['busy', 'mdi:loading', AV_DOING[cur.kind] || 'Working']
        : g === 'error' ? ['bad', 'mdi:close-circle', 'Failed']
          : cool ? ['wait', 'mdi:snowflake', 'Cooling down']
            : g === 'on' ? ['ok', 'mdi:check-circle', v.state === 'stopping' ? 'Still on' : 'Ready']
              : g === 'starting' ? ['busy', 'mdi:loading', 'Turning on'] : g === 'stopping' ? ['busy', 'mdi:loading', 'Turning off']
                : g === 'unavailable' ? ['bad', 'mdi:lan-disconnect', 'Unavailable']
                  : ['wait', 'mdi:circle-outline', v.state === 'stopping' ? 'Off' : 'Waiting'];
      return `<div class="plc-avdev ${cls}"><ha-icon icon="${icon}"></ha-icon><span class="n">${esc(d.name)}</span><span class="s">${esc(text)}${val && !['on', 'off'].includes(val) && cls !== 'busy' ? ` · ${esc(val)}` : ''}</span></div>`;
    }).join('');
    const others = v.state === 'active' ? r.activities.filter((a) => a.id !== v.activity) : [];
    const html = `<div class="plc-avhead"><div class="plc-eyebrow">${esc(word)} · ${esc(r.name)}</div>
        <button class="plc-icon-btn plc-avx" data-avx title="Close"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <h2 class="plc-big">${esc(act?.name || 'Room')}</h2>
      ${this._avPending?.title && ['starting', 'idle'].includes(v.state) ? `<div class="plc-avthen"><ha-icon icon="mdi:play-circle-outline"></ha-icon><span>Then playing <b>${esc(this._avPending.title)}</b></span>
        <button class="plc-btn" data-avcancel><ha-icon icon="mdi:close"></ha-icon>Cancel</button></div>` : ''}
      ${total ? `<div class="plc-avsteps"><div class="plc-bar-track"><div class="plc-bar-fill" style="width:${Math.round(step / total * 100)}%"></div></div><span>Step ${step} of ${total}</span></div>` : ''}
      ${doing && ['starting', 'stopping'].includes(v.state) ? `<div class="plc-meta plc-avnow"><ha-icon icon="mdi:loading"></ha-icon>${esc(doing)}</div>` : ''}
      ${rows ? `<div class="plc-avdevs">${rows}</div>` : ''}
      ${cooling.length ? `<div class="plc-meta">Cooling down: ${esc(cooling.join(', '))}</div>` : ''}
      ${v.error ? `<div class="plc-averr"><ha-icon icon="mdi:alert-circle"></ha-icon>${esc(v.error)}</div>` : ''}
      ${(v.warnings || []).map((w) => `<div class="plc-meta plc-avwarn"><ha-icon icon="mdi:alert-outline"></ha-icon>${esc(w)}</div>`).join('')}
      <div class="plc-btns">${v.state === 'error' && v.activity ? `<button class="plc-btn main" data-avretry><ha-icon icon="mdi:refresh"></ha-icon>Retry${this._avPlayItem ? ` and play ${esc(this._avPlayItem.it.show || this._avPlayItem.it.title || '')}` : ''}</button>` : ''}
        ${['error', 'starting', 'active'].includes(v.state) ? '<button class="plc-btn" data-avstop><ha-icon icon="mdi:power"></ha-icon>Turn off</button>' : ''}</div>
      ${others.length ? `<div class="plc-avother"><div class="plc-eyebrow">Switch to</div><div class="plc-btns">${others.map((a) => `<button class="plc-btn" data-avstart="${esc(a.id)}"><ha-icon icon="${esc(a.icon || 'mdi:play')}"></ha-icon>${esc(a.name)}</button>`).join('')}</div></div>` : ''}`;
    if (box.dataset.v !== html) { box.dataset.v = html; box.innerHTML = html; }
  },
  /** Phones: a slim bar above the content while the room starts / stops / failed; a tap opens the flow full screen. */
  _avBar() {
    const slot = this._root?.querySelector('.plc-avbar-slot');
    if (!slot) return;
    const v = this._avView, r = this._avRoom(), tablet = this._npMode() === 'panel' && !this._phone;
    const on = !!(v && r && !tablet && !this._v.avFull && ['starting', 'stopping', 'error'].includes(v.state));
    const [step, total] = Array.isArray(v?.progress) ? v.progress : [0, 0];
    const html = on ? `<button class="plc-avbar ${esc(v.state)}" data-avbar><ha-icon icon="${v.state === 'error' ? 'mdi:alert-circle' : 'mdi:loading'}"></ha-icon>
      <span>${esc(r.name)}: ${esc({ starting: 'starting', stopping: 'turning off', error: 'failed' }[v.state])}${total ? ` · ${step} of ${total}` : ''}</span><ha-icon icon="mdi:chevron-right"></ha-icon></button>` : '';
    if (slot.dataset.v !== html) { slot.dataset.v = html; slot.innerHTML = html; }
  },
  /** The header's Activity button: Power on / off, or Activity with a menu when several use this TV. */
  _avButtonHtml(style) {
    const r = this._avRoom();
    if (!r) return '';
    const st = this._avState(), one = r.activities.length === 1, run = r.activities.find((a) => a.id === this._avView?.activity);
    const label = st === 'idle' ? (one ? 'Power on' : 'Activity') : st === 'active' ? 'Power off' : st === 'starting' ? 'Starting…' : st === 'stopping' ? 'Turning off…' : 'Failed';
    const hold = st === 'idle' ? Number(cfg(this._c, 'av_hold_ms')) : st === 'active' ? Number(cfg(this._c, 'av_off_ms')) : 0;
    const title = st === 'idle' ? (one ? `Start ${r.activities[0].name}` : `Start an activity in ${r.name}`) : st === 'active' ? `${run?.name || 'On'} · hold to turn ${r.name} off; tap to see it` : `${r.name}: ${label}`;
    const s = style || 'both', ic = '<ha-icon icon="mdi:power"></ha-icon>';
    const face = s === 'icon' ? ic : s === 'label' ? esc(label) : `${ic}${esc(label)}`;
    return `<button class="plc-chip plc-avbtn st-${esc(st)}${s === 'icon' ? ' icononly' : ''}" data-avbtn${hold > 0 ? ` data-rmhold="${hold}" data-rmlabel="${esc(st === 'idle' ? 'Power on' : 'Power off')}"` : ''}${st === 'active' ? ' data-avtap' : ''} title="${esc(title)}">${face}</button>`;
  },
  _avPress(el) {
    const r = this._avRoom();
    if (!r) return;
    const st = this._avState(), tapped = this._avTapped; this._avTapped = false;
    if (st === 'starting' || st === 'stopping' || st === 'error' || (st === 'active' && tapped)) { this._v.avOpen = true; this._v.avHidden = null; this._avOnView(this._avView); return; }
    if (st === 'active') {
      if (!(Number(cfg(this._c, 'av_off_ms')) > 0) && !window.confirm(`Turn ${r.name} off?`)) return;
      this._avStop(); return;
    }
    if (r.activities.length === 1) {
      const a = r.activities[0];
      if (!(Number(cfg(this._c, 'av_hold_ms')) > 0) && !window.confirm(`Would you like to start activity: ${a.name}?`)) return;
      this._avStart(a.id); return;
    }
    if (!(Number(cfg(this._c, 'av_hold_ms')) > 0) && !window.confirm(`Start an activity in ${r.name}?`)) return;
    this._menu(el, `Start in ${r.name}`, r.activities.map((a) => ({ icon: a.icon || 'mdi:play', label: a.name, attr: `data-avstart="${esc(a.id)}"` })));
  },
  _avStart(id) {
    const r = this._avRoom();
    if (!r) return;
    this._v.avOpen = true; this._v.avHidden = null;
    this._hass.callService('easy_av_control', 'start_activity', { room: r.room, activity: id }).catch((err) => this._toast(`Start: ${err?.message || err}`));
    this._avOnView(this._avView);
  },
  _avStop() {
    const r = this._avRoom();
    if (!r) return;
    this._v.avOpen = true; this._v.avHidden = null;
    this._hass.callService('easy_av_control', 'stop_activity', { room: r.room }).catch((err) => this._toast(`Turn off: ${err?.message || err}`));
    this._avOnView(this._avView);
  },

  /** The auto close countdown: a ring with the seconds and Cancel over the poster. */
  _npRing() {
    const C = 2 * Math.PI * 26, e = this._npEnd, left = Math.max(0, e.total - (Date.now() - e.at));
    return `<button class="plc-ring plc-npclose" data-npclosecancel title="Keep Now playing open"><svg viewBox="0 0 60 60"><circle class="bg" cx="30" cy="30" r="26"></circle>
      <circle class="fg" cx="30" cy="30" r="26" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - left / e.total)).toFixed(2)}"></circle></svg>
      <span class="plc-ring-t"><span class="plc-ring-n">${Math.ceil(left / 1000)}</span><span class="plc-ring-c">Cancel</span></span></button>`;
  },
  _npCloseStart(tv, np) {
    const total = Math.max(1, Number(cfg(this._c, 'np_close_s')) || 5) * 1000, C = 2 * Math.PI * 26;
    this._npEnd = { tv: tv.id, at: Date.now(), total, title: np.title };
    clearInterval(this._npEndT);
    this._npEndT = setInterval(() => {
      const e = this._npEnd;
      if (!e) { clearInterval(this._npEndT); return; }
      const left = e.total - (Date.now() - e.at);
      if (left <= 0) {   // close it, as the X does
        this._npCloseStop();
        const now = nowPlaying(this._hass, this._tv(), this._c);
        this._v.npFull = false; this._v.npOpen = null; this._v.npHidden = now ? `${now.tv?.id}|${now.title}` : null; this._npShown = null;
        this._renderNP(true); return;
      }
      for (const r of this._root?.querySelectorAll('.plc-npclose') || []) {
        r.querySelector('.fg')?.setAttribute('stroke-dashoffset', (C * (1 - left / e.total)).toFixed(2));
        const n = r.querySelector('.plc-ring-n'); if (n) n.textContent = Math.ceil(left / 1000);
      }
    }, 100);
  },
  _npCloseStop() { if (!this._npEnd) return; clearInterval(this._npEndT); this._npEnd = null; this._root?.querySelectorAll('.plc-npclose').forEach((r) => r.remove()); },

  _controls(np, big = true) {
    if (!np?.live) return '';
    const playing = np.st.state === 'playing';
    const b = (a, icon, title) => `<button class="plc-icon-btn" data-np="${a}" title="${title}"><ha-icon icon="mdi:${icon}"></ha-icon></button>`;
    const play = `<button class="plc-icon-btn${big ? ' big' : ''}" data-np="${playing ? 'pause' : 'play'}" title="${playing ? 'Pause' : 'Play'}"><ha-icon icon="mdi:${playing ? 'pause' : 'play'}"></ha-icon></button>`;
    const back = `${b('skip:-30', 'rewind-30', 'Back 30 s')}${b('skip:-10', 'rewind-10', 'Back 10 s')}`;
    const fwd = `${b('skip:10', 'fast-forward-10', 'Forward 10 s')}${b('skip:30', 'fast-forward-30', 'Forward 30 s')}`;
    const rest = `${b('stop', 'stop', 'Stop')}${b('home', 'home', 'Home')}${cfg(this._c, 'np_volume') !== false ? this._volumeHtml(np) : ''}`;
    const sz = `--np-s:${Math.max(0.5, Math.min(2, Number(cfg(this._c, 'np_scale')) / 100 || 1))};--np-ps:${Math.max(0.5, Math.min(2, Number(cfg(this._c, 'np_play_scale')) / 100 || 1))}`;
    if (big && cfg(this._c, 'np_play_center') !== false)
      // two rows, each centred on its middle: Play / Pause above, the volume under it (Stop on its left, Home on its right)
      return `<div class="plc-np-ctl center" style="${sz}"><div class="plc-np-row sym"><span class="l">${back}</span>${play}<span class="r">${fwd}</span></div>
        <div class="plc-np-row sym"><span class="l">${b('stop', 'stop', 'Stop')}</span>${cfg(this._c, 'np_volume') !== false ? this._volumeHtml(np) : '<span></span>'}<span class="r">${b('home', 'home', 'Home')}</span></div></div>`;
    return `<div class="plc-np-ctl" style="${sz}">${back}${play}${fwd}${rest}</div>`;
  },

  _volumeHtml(np) {
    const vent = np?.tv?.volume_entity || np?.tv?.pipup;   // the TV's volume player (an AV processor), else PiPup
    const st = vent && this._hass.states[vent];
    const muted = !!st?.attributes?.is_volume_muted, lvl = st?.attributes?.volume_level;
    const n = lvl != null && Number.isFinite(Number(lvl)) ? Math.round(Number(lvl) * 100) : null;
    const style = cfg(this._c, 'np_volume_style');
    if (style === 'buttons') {
      return `<span class="plc-vol"><button class="plc-icon-btn" data-np="volume_down" title="Volume down"><ha-icon icon="mdi:volume-minus"></ha-icon></button>
        <button class="plc-icon-btn" data-np="mute" title="${muted ? 'Unmute' : 'Mute'}"><ha-icon icon="mdi:${muted ? 'volume-off' : 'volume-high'}"></ha-icon></button>
        <button class="plc-icon-btn" data-np="volume_up" title="Volume up"><ha-icon icon="mdi:volume-plus"></ha-icon></button>
        ${n != null ? `<span class="plc-vol-n">${n}</span>` : ''}</span>`;
    }
    // one rocker: − | the level (tap to mute) | +; the fill bar shades it to the level (and, if allowed, drags to set it)
    const fill = style === 'fill', drag = fill && !!cfg(this._c, 'np_volume_drag') && n != null;
    const mid = n != null ? `<span class="plc-vol-n">${n}</span><small>${muted ? 'Muted' : 'Vol'}</small>` : `<ha-icon icon="mdi:${muted ? 'volume-off' : 'volume-high'}"></ha-icon>`;
    return `<span class="plc-vol plc-vrock${fill ? ' fill' : ''}${muted ? ' muted' : ''}${drag ? ' drag' : ''}"${drag ? ' data-vfill' : ''} style="--v:${n ?? 0}%">
      ${fill ? '<i class="plc-vfill"></i>' : ''}<button class="plc-vr-b" data-np="volume_down" title="Volume down"><ha-icon icon="mdi:minus"></ha-icon></button>
      <button class="plc-vr-n" data-np="mute" title="${muted ? 'Unmute' : 'Mute'}">${mid}</button>
      <button class="plc-vr-b" data-np="volume_up" title="Volume up"><ha-icon icon="mdi:plus"></ha-icon></button></span>`;
  },
  /** The fill bar's drag (np_volume_drag): set the volume to where you let go. */
  _onVolDrag(e) {
    const bar = e.target.closest?.('[data-vfill]');
    if (!bar || e.target.closest('.plc-vr-b, .plc-vr-n')) return false;
    const set = (ev) => { const r = bar.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)); bar.style.setProperty('--v', `${Math.round(f * 100)}%`);
      const nn = bar.querySelector('.plc-vol-n'); if (nn) nn.textContent = Math.round(f * 100); return f; };
    let f = set(e);
    const move = (ev) => { f = set(ev); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); this._control('volume_set', Math.round(f * 100) / 100); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
    return true;
  },

  _powerHtml(np) {
    const on = np && (np.on ?? !['off', 'unavailable', 'standby'].includes(np.st?.state));
    if (on && np.tv && np.tv.power_off === false) return '';   // no ADB / Android TV Remote: Plex Center never turns it off
    return `<button class="plc-icon-btn plc-power${on ? ' on' : ''}" data-np="${on ? 'power_off' : 'power_on'}" title="Turn the TV ${on ? 'off' : 'on'}"><ha-icon icon="mdi:power"></ha-icon></button>`;
  },

  /** Up next for the episode playing on the card's TV: { cur, next, left } once the details are known; fetches them once. */
  _upNext(np = nowPlaying(this._hass, this._tv())) {
    if (!cfg(this._c, 'up_next') || !np?.live) return null;
    const tv = np.tv, s1 = this._sessionFor(tv), sess = s1?.type === 'episode' ? s1 : null;
    if (!sess?.key) return null;
    const key = `item:${tv.id}:${sess.key}`, d = peek(key);
    if (!d) {
      if (!this._upLoading?.has(key)) {
        (this._upLoading ||= new Set()).add(key);
        cached(this._hass, key, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: sess.key })).then(() => this._renderNP(true)).catch(() => {}).finally(() => this._upLoading.delete(key));
      }
      return null;
    }
    if (!d.next?.key) return null;
    const dur = Number(np.st.attributes.media_duration) || d.duration || 0, pos = livePosition(np.st) ?? 0;
    return { cur: sess.key, next: d.next, left: dur ? Math.max(0, dur - pos) : null };
  },
  _upNextHtml(np, compact = false) {
    const u = this._upNext(np);
    if (!u || u.left == null || (u.left > (Number(cfg(this._c, 'up_next_secs')) || 120) && !this._inCredits(np))) return '';
    const n = u.next, stop = this._stopAfter === u.cur;
    return `<div class="plc-upnext${compact ? ' compact' : ''}">${!compact && n.still ? `<div class="plc-upnext-img" style="background-image:url('${cssUrl(n.still)}')"></div>` : ''}
      <div class="plc-upnext-txt"><div class="plc-eyebrow">Up next <span data-upnext-t>${stop ? '· stopping after this' : `in ${fmtTime(u.left)}`}</span></div>
        <div class="plc-t">S${n.season} · E${n.episode} · ${esc(n.title)}</div></div>
      <div class="plc-upnext-btns"><button class="plc-btn main" data-upnext-play><ha-icon icon="mdi:skip-next"></ha-icon>Play next</button>
        <button class="plc-btn${stop ? ' on' : ''}" data-upnext-stop><ha-icon icon="mdi:stop-circle-outline"></ha-icon>${stop ? 'Keep playing' : 'Stop after this'}</button></div></div>`;
  },
  /** The final credits have started (Plex's marker): Up next shows from there, not only near the end. */
  _inCredits(np) {
    const mk = this._mk, c = mk?.tv === np?.tv?.id && mk.credits;
    if (!c) return false;
    const d = Number(np.st?.attributes?.media_duration) || 0, p = livePosition(np.st) ?? 0;
    return p >= c[0] && (!d || c[1] >= d - 10);
  },
  /** Every second: the countdown, Stop after this, and the optional auto-play. */
  _upTick(np) {
    const u = this._upNext(np), limit = Number(cfg(this._c, 'up_next_secs')) || 120;
    const shown = !!(u && u.left != null && (u.left <= limit || this._inCredits(np)));
    if (shown !== !!this._upShown) { this._upShown = shown; this._renderNP(true); return; }
    if (!u || u.left == null) return;
    this._root.querySelectorAll('[data-upnext-t]').forEach((x) => { x.textContent = this._stopAfter === u.cur ? '· stopping after this' : `in ${fmtTime(u.left)}`; });
    if (u.left > 4 || this._upFired === u.cur) return;
    if (this._stopAfter === u.cur) {
      this._upFired = u.cur; this._stopAfter = null;
      this._hass.callService('plex_center', 'control', { tv: np.tv.id, action: 'stop' }).catch(() => {});
    } else if (cfg(this._c, 'up_next_autoplay') && u.left <= 2 && np.tv?.settings?.at_credits !== 'next') {   // the TV plays next by itself
      this._upFired = u.cur;
      setTimeout(() => this._hass.callService('plex_center', 'play', { tv: np.tv.id, key: String(u.next.key), mode: 'play' }).catch(() => {}), 3000);
    }
  },

  _bar(np, mid = '') {
    if (!np?.live) return '';
    // with a middle (Now playing's running time): position | running time | ends at; else position | ends at | length
    return `<div class="plc-bar${seekable(np.tv) ? ' seek' : ''}" data-bar><div class="plc-bar-track"><div class="plc-bar-fill"></div></div></div>
      ${mid ? `<div class="plc-times mid"><span data-pos></span>${mid}<span data-ends></span></div>` : '<div class="plc-times"><span data-pos></span><span data-ends></span><span data-dur></span></div>'}`;
  },

  _panelHtml(np) {
    const rec = (!np.live || this._stuck(np.tv)) && this._resumeFor(np.tv);
    if (rec) return this._resumePanelHtml(np, rec);
    const others = this._tvs();
    const sessions = peek('sessions') || [];
    const who = (t) => {
      const s = this._sessionFor(t);
      if (s) return `${s.user} · ${s.show || s.title}`;
      return realOn(this._hass, t) ? 'playing' : this._tvSub(t).toLowerCase();
    };
    const move = others.length > 1 && !cfg(this._c, 'lock') && np.live && this._sessionFor(np.tv);
    // the icon (and app) sit under the picture: when the TV has no picture or it doesn't load (a 404 from another app), they show
    const app = np.st?.attributes?.app_name || '';
    // under the logo (seen when there's no poster or screen capture): is it playing?
    const paused = np.st?.state === 'paused';
    const status = np.live ? `<span class="plc-np-status${paused ? ' paused' : ''}"><ha-icon icon="mdi:${paused ? 'pause-circle' : 'play-circle'}"></ha-icon>${paused ? 'Show Paused' : 'Show in Progress'}</span>` : '';
    return `<div class="plc-side-card"><div class="plc-side-art"><div class="plc-side-ph">${appPh(np.live ? np.logo : null, app, `mdi:${np.live ? 'television-play' : 'television'}`)}${status}</div>
        ${np.art ? `<div class="plc-side-img" style="background-image:url('${cssUrl(np.art)}')"></div>` : ''}
        <button class="plc-icon-btn plc-np-x" data-npx title="Close"><ha-icon icon="mdi:close"></ha-icon></button>
        ${(() => { const sx0 = np.live && this._sessionFor(np.tv); return sx0 ? this._openShowHtml(sx0, 'plc-chip plc-np-move') : ''; })()}
        ${cfg(this._c, 'np_power') ? `<span class="plc-np-power">${this._powerHtml(np)}</span>` : ''}
        <button class="plc-icon-btn plc-np-remote" data-remoteopen title="Showtime Remote"><ha-icon icon="mdi:remote-tv"></ha-icon></button></div>
      <div class="plc-side-info"><div class="plc-eyebrow">${np.live ? (np.st.state === 'playing' ? 'Now playing' : 'Paused') : 'Standing by'} · ${esc(tvLabel(np.tv))}</div>
        <h2 class="plc-big">${esc(np.title)}</h2>${(() => {
          // ratings in the top-left corner; the episode line and Open show on one row; the running time between the
          // position and the end time; the app in the bottom-right corner
          const sx = np.live && this._sessionFor(np.tv), dur = Number(np.st?.attributes?.media_duration) || sx?.duration || 0;
          const pills = (sx ? this._ratingPills(sx) : []).join('');
          // Move to [cast] at the row's right end (Open show sits over the picture, top left)
          const run = dur ? `<span class="plc-fact plc-np-run"><ha-icon icon="mdi:clock-outline"></ha-icon>${esc(fmtRun(dur))}</span>` : '<span></span>';
          // on a phone: the ratings on the left and Move to on the right of one row, right under the picture
          const btn = move ? '<button class="plc-chip plc-np-showchip" data-movemenu title="Move to a different TV">Move to<ha-icon icon="mdi:cast"></ha-icon></button>' : '';
          const top = this._phone, show = top ? '' : btn;
          const row = `${np.sub ? `<span class="plc-info-sub">${esc(np.sub)}</span>` : ''}${show}`;
          if (top && (pills || btn)) return `<div class="plc-np-top"><span class="plc-np-rates">${pills}</span>${btn}</div>${row ? `<div class="plc-rates plc-np-facts">${row}</div>` : ''}${this._bar(np, run)}${np.live ? '<div class="plc-skipslot" data-skipmk></div>' : ''}`;
          return `${pills ? `<div class="plc-np-rates">${pills}</div>` : ''}${row ? `<div class="plc-rates plc-np-facts${show ? ' withshow' : ''}">${row}</div>` : ''}${this._bar(np, run)}${np.live ? '<div class="plc-skipslot" data-skipmk></div>' : ''}`; })()}${np.live ? this._controls(np) : `<div class="plc-np-ctl">${this._volumeHtml(np)}</div>`}${app && np.live ? `<span class="plc-np-app">${esc(app)}</span>` : ''}${this._upNextHtml(np)}</div></div>`;
  },

  /** Now playing for a TV that's off (or just woken) with something to resume. */
  _resumePanelHtml(np, r) {
    const art = this._resumeArt(np.tv, r), off = np.on !== true;
    const sub = r.kind === 'plex' ? (r.type === 'episode' && r.season != null ? `S${r.season} · E${r.episode}${r.show && r.title ? ` · ${r.title}` : ''}` : '') : (r.app || '');
    return `<div class="plc-side-card"><div class="plc-side-art"><div class="plc-side-ph"><ha-icon icon="mdi:television-off"></ha-icon>${r.app ? `<span>${esc(r.app)}</span>` : ''}</div>
        ${art ? `<div class="plc-side-img" style="background-image:url('${cssUrl(art)}')"></div>` : ''}
        <button class="plc-icon-btn plc-np-x" data-npx title="Close"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="plc-side-info"><div class="plc-eyebrow">${off ? 'TV is off' : 'Ready to resume'} · ${esc(tvLabel(np.tv))}</div>
        <h2 class="plc-big">${esc(r.show || r.title || r.app || 'Paused')}</h2>${sub ? `<div class="plc-meta">${esc(sub)}</div>` : ''}
        <div class="plc-meta">${esc(this._pausedAt(r))}</div>${(() => { const d = r.kind === 'plex' && peek(`item:${np.tv.id}:${r.key}`); return d ? this._openShowHtml(d, 'plc-chip') : ''; })()}
        ${r.kind === 'app' ? `<p class="plc-meta">Opens ${esc(r.app || 'the app')} and presses Play; if the TV closed it, pick the title in its Continue watching row.</p>` : ''}
        <div class="plc-btns"><button class="plc-btn main" data-resume="${esc(np.tv.id)}"><ha-icon icon="mdi:power"></ha-icon>${off ? 'Turn on and resume' : 'Resume'}</button>
          <button class="plc-btn" data-resumex="${esc(np.tv.id)}"><ha-icon icon="mdi:close"></ha-icon>Forget it</button></div></div></div>`;
  },

  _progress() {
    const r = this._root;
    if (!r) return;
    const np = nowPlaying(this._hass, this._tv());
    if (!np?.live) return;
    this._upTick(np);
    const d = Number(np.st.attributes.media_duration) || 0;
    // after a seek, the bar stays at the target (and runs on) until the TV reports it: no jump back while it skips
    const live = livePosition(np.st), h = this._seekHeld;
    let held = null;
    if (h && h.tv === np.tv?.id) {
      const want = h.to + (np.st.state === 'playing' ? (Date.now() - h.at) / 1000 : 0);
      const rep = Date.parse(np.st.attributes.media_position_updated_at || '') || 0;
      // let go once the seek is done and the TV has reported a position since (Plex reports every few seconds)
      if ((h.done && rep > h.done) || Date.now() - h.at > 60000) this._seekHeld = null;   // a checked seek can take 20 s or more else held = want;
    }
    const p = this._seekTo ?? held ?? live ?? 0;
    r.querySelectorAll('[data-bar] .plc-bar-fill').forEach((f) => { f.style.width = d ? `${Math.min(100, (p / d) * 100)}%` : '0'; });
    r.querySelectorAll('[data-pos]').forEach((x) => { x.textContent = fmtTime(p); });
    r.querySelectorAll('[data-dur]').forEach((x) => { x.textContent = d ? fmtTime(d) : ''; });
    r.querySelectorAll('[data-ends]').forEach((x) => { x.textContent = d ? `Ends ${endsAt(d - p, cfg(this._c, 'clock'))}` : ''; });
    this._markersFor(np);
    const skip = markerSkip(this._mk?.tv === np.tv?.id ? this._mk : null, p, d);
    const html = skip ? `<button class="plc-btn plc-skipmk" data-np="seek:${skip.to}"><ha-icon icon="mdi:skip-forward"></ha-icon>${skip.label}</button>` : '';
    r.querySelectorAll('[data-skipmk]').forEach((x) => { if (x.dataset.v !== html) { x.dataset.v = html; x.innerHTML = html; } });
  },
  /** The intro / credits of what plays on the TV (asked once per title; the integration caches them). */
  _markersFor(np) {
    const sig = `${np.tv?.id}|${np.title}`;
    if (!np.tv || this._mkSig === sig) return;
    this._mkSig = sig;
    ws(this._hass, 'markers', { tv: np.tv.id }).then((m) => { if (this._mkSig === sig) this._mk = m?.key ? { ...m, tv: np.tv.id } : null; })
      .catch(() => { if (this._mkSig === sig) this._mk = null; });
  },

  _onScrub(e) {
    const bar = e.target.closest?.('[data-bar].seek');
    if (!bar) return;
    const np = nowPlaying(this._hass, this._tv());
    const d = Number(np?.st?.attributes?.media_duration) || 0;
    if (!d) return;
    const at = (ev) => { const b = bar.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - b.left) / b.width)) * d; };
    this._seekTo = at(e); this._progress();
    const move = (ev) => { this._seekTo = at(ev); this._progress(); };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const to = this._seekTo; this._seekTo = null;
      const held = { tv: this._tv()?.id, to, at: Date.now() };
      this._seekHeld = held;
      this._control('seek', to)?.finally(() => { held.done = Date.now(); });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  },

  _control(action, value) {
    const tv = this._tv();
    if (!tv) return;
    const stop = action === 'power_on' ? this._roomWatch(tv) : () => {};
    return this._hass.callService('plex_center', 'control', { tv: tv.id, action, ...(value != null ? { value: Number(value) } : {}) })
      .catch((err) => this._toast(`${action === 'power_on' ? 'Turn on' : action}: ${err?.message || err}`)).finally(stop);
  },

  /** Ask the integration what other apps play (title + poster), once per app and title; repaint when it answers. */
  _appMetaFetch() {
    for (const tv of this._tvs()) {
      const k = appMetaKey(this._hass, tv), hit = k && CACHE.get(k);
      if (!k || hit?.pending || (hit && (hit.data || Date.now() - hit.ts < 60000))) continue;   // nothing found: ask again after a minute
      cached(this._hass, k, 6 * 3600000, () => ws(this._hass, 'app_media', { tv: tv.id }).catch(() => null), { force: !!hit })
        .then((d) => { if (d) { this._renderNP(true); this._appSig = null; this._updateStates(); } }).catch(() => {});
    }
  },
  /** The marker popups (a TV's Automations → Popup on the card): one subscription per card. */
  _mkPopSub() {
    const conn = this._hass?.connection;
    if (this._mkPopOn || !conn?.subscribeMessage) return;
    this._mkPopOn = Promise.resolve(conn.subscribeMessage((d) => this._mkPop(d), { type: 'plex_center/markers/subscribe' })).catch(() => { this._mkPopOn = null; return null; });
  },
  _mkPop(d) {
    if (!d || !this._root?.isConnected) return;
    if (d.popup === 'tv' && d.tv !== this._tv()?.id) return;   // only cards showing that TV
    let box = this._root.querySelector('.plc-mkpops');
    if (!box) { box = document.createElement('div'); box.className = 'plc-mkpops'; this._root.appendChild(box); }
    const el = document.createElement('button');
    el.className = 'plc-mkpop'; el.type = 'button'; el.title = 'Close';
    el.innerHTML = `<ha-icon icon="mdi:bookmark-outline"></ha-icon><span><b>${esc(d.title || 'Marker')}</b><small>${esc(d.text || '')}</small></span>`;
    el.addEventListener('click', () => el.remove());
    box.appendChild(el);
    while (box.children.length > 4) box.firstElementChild.remove();
    setTimeout(() => el.remove(), 8000);
  },
  _updateStates() {
    if (!this._root) return;
    this._mkPopSub();
    this._avFetch();
    const psig = JSON.stringify(this._tvs().map((t) => [t.id, tvPower(this._hass, t), realOn(this._hass, t)]));
    if (this._psig !== undefined && psig !== this._psig) { clearTimeout(this._rsT); this._rsT = setTimeout(() => this._fetchResumes(true), 2500); }
    this._psig = psig;
    for (const tv of this._tvs()) {
      const cls = this._dotCls(tv);
      for (const el of this._root.querySelectorAll(`[data-dot="${tv.id}"]`)) {
        if (el.classList.contains('plc-cast')) { el.className = `plc-cast ${cls}`; el.setAttribute('icon', cls ? 'mdi:cast' : 'mdi:cast-off'); } else el.className = `plc-dot ${cls}`;
      }
    }
    this._appMetaFetch();
    this._renderNP();
    const asig = JSON.stringify(this._appSessions().map((x) => [x._tv, x.title, x.player, x.player_state, x.poster]));
    if (asig !== this._appSig) { this._appSig = asig; this._paintWatching(); }
    if (this._v.tab === 'home') {
      this._paintUpcoming();
      homeOrder(this._c).filter((id) => secType(this._c, id) === 'recent' && secStyle(this._c, id).s.source).forEach((id) => this._paintRecent(id));
    }
  },

  // ---- events

  _onClick(e) {
    const t = (sel) => e.target.closest?.(sel);
    let el;
    if (t('[data-tabx]')) { this._v.tabx = !this._v.tabx; this._renderTop(); return; }   // the page button: expand / fold
    if (this._v.tabx && !t('.plc-tabx')) { this._v.tabx = false; this._renderTop(); }      // a tap anywhere else folds it
    if (t('.plc-ask')) {   // the power-on confirmation
      if (t('[data-askyes]')) this._askEnd(true);
      else if ((el = t('[data-askno]')) && (e.target === el || el.tagName === 'BUTTON')) this._askEnd(false);
      return;
    }
    if (t('[data-rmroot]')) {   // the Showtime Remote
      if (t('[data-rmwake]')) { this._rmActive(); return; }   // blacked out: the first tap only wakes it
      this._rmActive();
      if (t('[data-rmclose]')) { this._closeRemote(); return; }
      if (t('[data-dmslot]') || t('[data-rmdemos]')) { this._dmClick(e, t); return; }
      if (t('[data-rmpopx]')) { this._rmPop = null; this._rmPaintPop(); return; }
      if ((el = t('[data-rmsleep]'))) { this._rmSleepSet(el.dataset.rmsleep); return; }
      if ((el = t('[data-rmitem]'))) { const how = this._rmHow; this._rmHow = null; const [, i] = el.dataset.rmitem.split('|'); this._rmAddlPress(Number(i), how); return; }
      if ((el = t('[data-rmrun]'))) { const [i, j] = el.dataset.rmrun.split('|').map(Number); const x = this._rmAddl()[i], tr = x?.trig[j]; if (tr) this._rmRun({ ...tr, name: x.name }); return; }
      if ((el = t('[data-rmseekto]'))) { const tv0 = this._rmTv(); this._hass.callService('plex_center', 'control', { tv: tv0.id, action: 'seek', value: Number(el.dataset.rmseekto) }).catch((e2) => this._toast(`seek: ${e2?.message || e2}`)); return; }
      if ((el = t('[data-rmkey]'))) { const tv0 = this._rmTv(); this._hass.callService('plex_center', 'control', { tv: tv0.id, action: el.dataset.rmkey }).catch((e2) => this._toast(`${el.dataset.rmkey}: ${e2?.message || e2}`)); return; }
      if ((el = t('[data-rmnextsel]'))) { this._rmNextSel = Number(el.dataset.rmnextsel); this._rmPaintPop(); return; }
      if ((el = t('[data-rmnextplay]'))) { const ep = this._rmNext?.list?.[Number(el.dataset.rmnextplay)]; if (ep) { this._rmPop = null; this._rmPaintPop(); this._play(ep, 'play', { tv: this._rmTv() }); } return; }
      if ((el = t('[data-rmlset]'))) { const [i, k] = el.dataset.rmlset.split('|'); this._rmLightSet(Number(i), k); return; }
      if ((el = t('[data-rmpower]'))) { this._rmPowerPress(); return; }
      if ((el = t('[data-rmavstart]'))) { this._rmPop = null; this._rmPaintPop(); this._avStart(el.dataset.rmavstart); this._toast('Starting…'); return; }
      if ((el = t('[data-rm]'))) { this._rmPress(el.dataset.rm, el.dataset.rmstep); return; }
      return;
    }
    if ((el = t('[data-avbtn]'))) { e.stopPropagation(); this._avPress(el); return; }
    if ((el = t('[data-avpick]'))) { e.stopPropagation(); const done = this._avPickDone; this._avPickDone = null; this._closeMenu?.(); done?.(el.dataset.avpick); return; }
    if (t('[data-avcancel]')) { const tv = this._tv(); this._avPlayItem = null; this._avPending = null; if (tv) ws(this._hass, 'av_pending', { tv: tv.id, cancel: true }).catch(() => {}); this._avPaint(); return; }
    if (t('[data-avretry]')) { const p = this._avPlayItem; if (p) this._play(p.it, p.mode, { activity: p.activity, confirmed: true, tv: this._tvs().find((x) => x.id === p.tv) }); else if (this._avView?.activity) this._avStart(this._avView.activity); return; }
    if ((el = t('[data-avstart]'))) { e.stopPropagation(); this._closeMenu?.(); this._avStart(el.dataset.avstart); return; }
    if (t('[data-avstop]')) { this._avStop(); return; }
    if (t('[data-avx]')) { const v = this._avView; this._v.avOpen = false; this._v.avFull = false; this._v.avHidden = v ? `${v.state}|${v.activity}` : null; this._npSig = null; this._renderNP(true); this._avBar(); return; }
    if (t('[data-avbar]')) { this._v.avFull = true; this._v.avHidden = null; this._renderNP(true); return; }
    if ((el = t('[data-npfor]'))) { e.stopPropagation(); this._openNpFor(this._tvs().find((x) => x.id === el.dataset.npfor), true); return; }
    if (t('[data-remoteopen]')) { this._openRemote(); return; }
    if (t('.plc-vasheet .plc-tile') && !t('[data-qplay]')) this._closeSheet(true);
    if ((el = t('[data-epinfo]'))) {
      const ep = (this._lists.get('eps') || [])[Number(el.dataset.epinfo)], cur = this._detailItem;
      if (ep?.key) {
        const showKey = ep.show_key || (cur?.type === 'show' ? cur.key : cur?.show_key);
        const e = { ...ep, type: ep.type || 'episode', show: ep.show || (cur?.type === 'show' ? cur.title : cur?.show), show_key: showKey };
        this._lists.set('epdetail', [e]);
        this._v.detail = { list: 'epdetail', i: 0 };
        this._v.moreEps = e.key; this._v.seasonPicked = true;
        this._renderDetail();
      }
      return;
    }
    if (t('[data-moreeps]')) { const it = this._detailItem; this._v.moreEps = this._v.moreEps ? null : it?.key; this._v.seasonPicked = false; this._renderDetail(); return; }
    if ((el = t('[data-openshow]'))) { e.stopPropagation(); this._closeMenu?.(); this._openShow(el.dataset.openshow, el.dataset.showtitle); return; }
    const menu = this._root.querySelector('.plc-menu');
    if (menu) {
      const inMenu = !!t('.plc-menu'), sameBtn = this._menuAnchor && this._menuAnchor.contains(e.target);
      if (!inMenu) { this._closeMenu(); if (sameBtn) return; }
      else if (t('.plc-menu-i')) setTimeout(() => this._closeMenu());
    }
    if (t('[data-reload]')) { try { location.reload(); } catch { /* */ } return; }
    if (this._v.tab === 'calendar' || t('.plc-cq')) { if (this._calClick(t)) return; }
    if ((el = t('[data-tabmenu]'))) { this._tabMenu(el); return; }
    if ((el = t('[data-pagedrop]'))) { this._pageDrop(el); return; }
    if ((el = t('[data-fmenu]'))) { this._fMenu(el, el.dataset.fmenu); return; }
    if ((el = t('[data-fset]'))) {
      const [k, ...rest] = el.dataset.fset.split(':'), val = rest.join(':');
      if (k === 'watched') this._v.unwatched = val === '1'; else if (k === 'length') this._v.short = !!val; else if (k === 'sort') this._v.sort = val || 'title'; else this._v[k] = val;
      this._v.detail = null; this._closeMenu();
      this._renderTop(); this._renderMain(); this._renderDetail();
      if (this._root.querySelector('.plc-fpanel')) this._filtersPopover();
      return;
    }
    if ((el = t('[data-pickmenu]'))) { this._pickMenu(el); return; }
    if ((el = t('[data-pickto]'))) {
      const id = el.dataset.pickto;
      this._pickTv = id === 'local' ? 'local' : this._tvs().find((x) => x.id === id);
      this._closeMenu();
      if (this._root.querySelector('.plc-sheet')) {
        this._root.querySelectorAll('.plc-sheet [data-pickmenu]').forEach((n) => { n.outerHTML = this._pickChip(); });
        const cp = this._root.querySelector('.plc-cq [data-calplay]'), tg = this._target();
        if (cp && this._calHit) cp.innerHTML = `<ha-icon icon="mdi:${tg === 'local' ? 'open-in-new' : 'play'}"></ha-icon>${tg === 'local' ? 'Open on this device' : `${this._calHit.type === 'show' ? 'Play next episode' : 'Play'} on ${esc(tvLabel(tg))}`}`;
        this._armPopup();
      } else this._renderDetail();
      return;
    }
    if ((el = t('[data-movemenu]'))) { this._moveMenu(el); return; }
    if ((el = t('[data-moveto]'))) { const tv = this._tvs().find((x) => x.id === el.dataset.moveto); this._closeMenu(); if (tv) this._moveTo(tv); return; }
    if ((el = t('[data-resume]'))) { this._resume(el.dataset.resume); return; }
    if ((el = t('[data-resumex]'))) {
      ws(this._hass, 'resume_forget', { tv: el.dataset.resumex }).then(() => this._fetchResumes(true)).catch(() => {});
      return;
    }
    if ((el = t('[data-sesstv]'))) {
      if (el.closest('.plc-watchpop')) this._closeSheet(true);
      const tv = this._tvs().find((x) => x.id === el.dataset.sesstv);
      if (!tv) return;
      this._openNpFor(tv); return;
    }
    if ((el = t('[data-seasonmenu]'))) {
      const list = this._seasonsOf || [];
      if (list.length > 1) this._menu(el, 'Season', list.map((x) => ({ icon: x.watched ? 'mdi:check-circle-outline' : 'mdi:layers-outline', label: x.title,
        sub: x.episodes ? `${x.watched_episodes || 0} of ${x.episodes} watched` : '', on: x.key === this._v.season, attr: `data-seasonpick="${esc(x.key)}"` })));
      return;
    }
    if ((el = t('[data-seasonpick]'))) {
      this._closeMenu(); this._v.season = el.dataset.seasonpick;
      const d = this._detailItem;
      if (d?.type === 'episode' && this._v.moreEps === d.key) { this._v.seasonPicked = true; this._paintMoreEps(d); } else if (d) this._paintSeasons(d);
      return;
    }
    if ((el = t('[data-cycle]'))) {
      e.stopPropagation();
      const id = el.dataset.cycle, on = secStyle(this._c, id).auto !== 'off';
      this._v.cycle = { ...(this._v.cycle || {}), [id]: !on }; this._c._cycle = this._v.cycle;
      this._saveView?.(); this._renderMain(); return;
    }
    if ((el = t('[data-viewsec]'))) { e.stopPropagation(); this._viewAll(el.dataset.viewsec); return; }
    if ((el = t('[data-seckind]'))) {
      e.stopPropagation();
      const [id, k] = el.dataset.seckind.split('|');
      const cur = this._kinds(id);
      this._v.secKind = { ...(this._v.secKind || {}), [id]: { ...cur, [k]: !cur[k] } };
      if (secType(this._c, id) === 'recent') this._paintRecent(id);
      else if (secType(this._c, id) === 'upcoming') this._paintUpcoming();
      else if (secType(this._c, id) === 'plexhub') this._paintPlexHubs();
      return;
    }
    if ((el = t('[data-secbar]'))) {
      const id = el.dataset.secbar, st = secStyle(this._c, id);
      this._v.secOpen = { ...(this._v.secOpen || {}), [id]: !(this._v.secOpen?.[id] ?? !st.collapsed) };
      el.closest('.plc-sec')?.classList.toggle('closed', !this._v.secOpen[id]);
      return;
    }
    if ((el = t('[data-trailerli]'))) { e.stopPropagation(); this._playTrailer(this._item(el.dataset.trailerli).item); return; }
    if ((el = t('[data-qplay]'))) { e.stopPropagation(); this._quickPlay(this._item(el.dataset.qplay), el.hasAttribute('data-direct')); return; }
    if ((el = t('[data-qrestart]'))) { e.stopPropagation(); const { item } = this._item(el.dataset.qrestart); if (item) this._play(item, 'restart'); return; }
    if ((el = t('[data-sheetplay]'))) { const it = this._sheetItem; this._closeSheet(true); if (it) this._play(it, el.dataset.sheetplay === 'restart' ? 'restart' : (it.type === 'show' ? 'next' : 'play')); return; }
    if ((el = t('[data-surprisecancel]'))) { clearInterval(this._count); el.remove(); return; }
    if (t('[data-surprise]')) { this._surprise(); return; }
    if ((el = t('[data-close-sheet]')) && (e.target === el || el.tagName === 'BUTTON')) { this._closeSheet(); return; }
    if ((el = t('[data-tv]'))) { const tv = this._tvs().find((x) => x.id === el.dataset.tv); if (tv) this._setTv(tv); return; }
    if ((el = t('[data-tab]'))) {
      if (this._v.tab === el.dataset.tab) { this._closeMenu(); if (this._v.tabx) { this._v.tabx = false; this._renderTop(); } return; }
      Object.assign(this._v, { tab: el.dataset.tab, detail: null, genre: '', decade: '', rating: '', short: false, tabx: false });
      this._renderTop(); this._renderMain(); this._renderDetail(); this._refresh(); return;
    }
    if ((el = t('[data-viewall]'))) {
      const lib = this._libraries()[0];
      if (lib) { Object.assign(this._v, { tab: lib.key, sort: 'added', detail: null }); this._renderTop(); this._renderMain(); this._renderDetail(); }
      return;
    }
    if (t('[data-fpop]')) { this._filtersPopover(); return; }
    if ((el = t('[data-seasonchip]'))) { this._v.season = el.dataset.seasonchip; if (this._detailItem) this._paintSeasons(this._detailItem); return; }
    if (t('[data-upnext-play]')) { const u = this._upNext(); if (u) { this._upFired = u.cur; this._play({ ...u.next }, 'play'); } return; }
    if (t('[data-upnext-stop]')) {
      const u = this._upNext();
      if (u) { this._stopAfter = this._stopAfter === u.cur ? null : u.cur; this._renderNP(true); this._toast(this._stopAfter ? 'Will stop after this episode' : 'Stop after this: off'); }
      return;
    }
    if (t('[data-recentclear]')) { try { localStorage.removeItem(RECENT_KEY); } catch { /* */ } this._root.querySelector('.plc-recent')?.remove(); return; }
    if ((el = t('[data-recent]'))) {
      const q = el.dataset.recent, input = this._root.querySelector('[data-search]') || this._portal?.querySelector('[data-search]');
      this._root.querySelector('.plc-recent')?.remove();
      if (input) { input.value = q; input.dispatchEvent(new Event('input', { bubbles: true })); }
      addRecent(q); return;
    }
    if ((el = t('[data-view]'))) {
      this._v.view = el.dataset.view === 'list' ? 'list' : 'grid'; this._v.detail = null;
      this._renderTop(); this._renderMain(); this._renderDetail();
      if (this._root.querySelector('.plc-fpanel')) this._filtersPopover();
      return;
    }
    if ((el = t('[data-jump]'))) {
      const main = this._root.querySelector('.plc-main'), grid = main.querySelector('.plc-grid'), start = Number(el.dataset.jump) || 0;
      if (!grid) return;
      this._v.detail = null; this._renderDetail();
      this._lists.set('grid', []); grid.innerHTML = '';
      main.querySelectorAll('.plc-jump-l').forEach((b) => b.classList.toggle('on', b === el));
      this._page(main, start);
      main.querySelector('.plc-gridwrap')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      return;
    }
    if (t('[data-searchopen]')) { this._v.searchOpen = true; this._renderTop(); (this._root.querySelector('[data-search]') || this._portal?.querySelector('[data-search]'))?.focus(); return; }
    if (t('[data-searchclose]')) {
      const had = !!this._v.query;
      Object.assign(this._v, { searchOpen: false, query: '' });
      this._renderTop();
      if (had) { if (this._v.tab === 'home') this._homeSearch(); else this._renderMain(); }
      return;
    }
    if ((el = t('[data-tvsheet]'))) { this._tvSheet(el); return; }
    if ((el = t('[data-tvpick]'))) { const tv = this._tvs().find((x) => x.id === el.dataset.tvpick); this._closeMenu(); if (tv) this._setTv(tv); return; }
    if (t('[data-fclear]')) {
      Object.assign(this._v, { unwatched: false, genre: '', decade: '', rating: '', short: false, sort: 'title', detail: null });
      this._renderTop(); this._renderMain(); this._renderDetail(); this._filtersPopover(); return;
    }
    if (t('[data-short]')) { this._v.short = !this._v.short; this._v.detail = null; this._renderTop(); this._renderMain(); this._renderDetail(); if (this._root.querySelector('.plc-fpanel')) this._filtersPopover(); return; }
    if ((el = t('[data-unw]'))) { this._v.unwatched = el.dataset.unw === '1'; this._v.detail = null; this._renderTop(); this._renderMain(); if (this._root.querySelector('.plc-fpanel')) this._filtersPopover(); this._renderDetail(); return; }
    if ((el = t('[data-hero]'))) {
      const [hid, d] = el.dataset.hero.includes('|') ? el.dataset.hero.split('|') : ['continue', el.dataset.hero];
      const [title, listId] = this._bnArgs?.[hid] || ['Continue watching', hid], items = this._lists.get(listId) || [];
      this._setHero(hid, (this._heroAt(hid) + Number(d) + items.length) % Math.max(1, items.length));
      const sec = this._root.querySelector(`[data-sec="${hid}"]`); if (sec) this._paintBanner(hid, sec, items, title, listId, true); return;
    }
    if ((el = t('[data-open]'))) {
      if (this._v.query) addRecent(this._v.query);
      const r = this._item(el.dataset.open);
      if (!r.item) return;
      if (cfg(this._c, 'tap_action') === 'play' && r.item.key) { this._quickPlay(r, false); return; }
      this._openDetail(r); el.classList.add('sel'); return;
    }
    if (t('[data-close]')) { this._v.detail = null; this._pickTv = null; this._root.querySelectorAll('.plc-tile.sel').forEach((n) => n.classList.remove('sel')); this._renderDetail(); return; }
    if ((el = t('[data-play]'))) { if (this._detailItem) this._play(this._detailItem, el.dataset.play); return; }
    if (t('[data-trailergo]')) { this._playTrailer(this._detailItem); return; }
    if ((el = t('[data-cwmark]'))) { this._markWatched((this._lists.get('continue') || [])[Number(el.dataset.cwmark)], true); return; }
    if ((el = t('[data-markall]'))) { this._markWatched(this._detailItem, el.dataset.markall === '1', 'hold_markall_ms'); return; }
    if ((el = t('[data-mark]'))) { this._markWatched(this._detailItem, el.dataset.mark === '1'); return; }
    if (t('[data-trailer]')) { if (this._detailItem?.trailer) this._trailer(this._detailItem.trailer); return; }
    if ((el = t('[data-np]'))) {
      const [a, v] = el.dataset.np.split(':');
      if (a === 'power_off' && !window.confirm(`Turn ${tvLabel(this._tv())} off?`)) return;
      if ((a === 'play' || a === 'play_pause') && this._stuck(this._tv())) { this._resume(this._tv().id); return; }
      this._control(a, v); return;
    }
    if (t('[data-watchpop]')) { this._watchPopover(); return; }
    if ((el = t('[data-wtoggle]'))) {
      const pl = el.dataset.wtoggle, sec = el.closest('[data-sec="watching"]'), open = !sec.classList.contains('closed');
      this._v.wOpen = { ...(this._v.wOpen || {}), [pl]: !open }; this._paintWatching(); return;
    }
    if (t('[data-npclose]')) { this._v.npFull = false; this._v.npForce = null; this._v.npOpen = null; this._renderNP(true); return; }
    if (t('[data-npclosecancel]')) { const tv = this._npEnd?.tv; this._npCloseStop(); this._npKept = tv; this._npSig = null; return; }
    if (t('[data-npx]')) {
      this._v.npForce = null;
      if (this._v.npFull) this._v.npFull = false;
      else { const np = nowPlaying(this._hass, this._tv()); this._v.npHidden = np ? `${np.tv?.id}|${np.title}` : null; this._v.npOpen = null; }
      this._renderNP(true); return;
    }
  },

  _onInput(e) {
    if (!e.target.matches?.('[data-search]')) return;
    this._v.query = e.target.value.trim();
    clearTimeout(this._qt);
    if (this._v.tab === 'home') { this._qt = setTimeout(() => this._homeSearch(), 350); return; }
    this._qt = setTimeout(() => { const main = this._root.querySelector('.plc-main'); this._lists.set('grid', []); if (main.querySelector('.plc-grid')) { main.querySelector('.plc-grid').innerHTML = ''; this._page(main, 0); } }, 300);
  },

  _onChange(e) {
    const el = e.target;
    if (el.matches?.('[data-sort]')) { this._v.sort = el.value; this._renderTop(); this._renderMain(); if (this._root.querySelector('.plc-fpanel')) this._filtersPopover(); return; }
    if (el.matches?.('[data-filter]')) { this._v[el.dataset.filter] = el.value; this._v.detail = null; this._renderTop(); this._renderMain(); this._renderDetail(); return; }
    if (el.matches?.('[data-season]')) { this._v.season = el.value; if (this._detailItem) this._paintSeasons(this._detailItem); }
  },
});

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
      ${open ? `<div class="plce-srcbox">${this._secStyleBody(id, 'source')}</div>` : ''}`;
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

// ------------------------------------------------------------------------------------- registration


// ---------------------------------------------------------------------------------------------- Showtime Remote
/** The remote's built-in buttons: [id, label, second line, icon, hold by default]. Volume up / down never need a hold. */
const RM_SLOTS = [
  ['vol_up', '', '', 'mdi:volume-plus', false], ['mute', 'Mute', '', 'mdi:volume-off', true], ['vol_down', '', '', 'mdi:volume-minus', false],
  ['back', '', '', 'mdi:rotate-left', true], ['play', '', '', 'mdi:play', true], ['fwd', '', '', 'mdi:rotate-right', true],
  ['intermission', 'Intermission', 'Pause', 'mdi:coffee-outline', true], ['endshow', 'End show', 'Stop', 'mdi:white-balance-sunny', true],
  ['sleep', 'Sleep', '', 'mdi:weather-night', true],
  ['next', 'Next episode', '', 'mdi:skip-next-circle-outline', false], ['nav', 'Navigate', '', 'mdi:gamepad-round-outline', false],
  ['subs', 'Subtitles', '', 'mdi:subtitles-outline', false], ['info', 'Info', '', 'mdi:information-outline', false],
];
/** The small buttons under the seek bar (Skip intro / credits shows there by itself when it applies). */
const RM_TOOLS = ['next', 'nav', 'subs', 'info'];
const RM_SLOT = Object.fromEntries(RM_SLOTS.map((x) => [x[0], x]));
/** Buttons that can be hidden (the rest are the remote itself). */
const RM_OPTIONAL = ['intermission', 'endshow', 'sleep', ...RM_TOOLS];
/** Hidden unless turned on: the Plex app ignores the Subtitles key (CAPTIONS) on the tested TVs (2026-11-29). */
const RM_HIDDEN_DEFAULT = ['subs'];
const ROW_TEXT_KEYS = ['title_text', 'line1_text', 'line2_text', 'line3_text', 'line4_text', 'line5_text'];
/** The Remote's settings each TV can have its own of (remote_tvs[tv]); the rest are the same on every TV. */
const RM_PER_TV = ['remote_buttons', 'remote_addl', 'remote_lights', 'remote_extra', 'remote_lights_popup'];
/** Additional Buttons (the right column). A trigger is run (script, scene, automation, button) or turned on / off. */
const RM_RUN_DOMAINS = ['script', 'scene', 'automation', 'button', 'input_button'];
const RM_SELECTS = ['input_select', 'select'];
const RM_TOGGLES = ['light', 'switch', 'input_boolean', 'fan', 'cover'];
/** The trigger search's type chips: [key, label, domains]. "Other": entities to show a state only (sensors, players). */
const RM_TRIG_FILTERS = [['script', 'Script', ['script']], ['automation', 'Automation', ['automation']], ['scene', 'Scene', ['scene']], ['light', 'Light', ['light']],
  ['switch', 'Switch', ['switch', 'input_boolean', 'fan', 'cover']], ['dropdown', 'Dropdown', RM_SELECTS],
  ['other', 'Other', ['binary_sensor', 'sensor', 'media_player', 'device_tracker', 'person', 'climate', 'lock', 'input_number', 'number']]];
const RM_DOM_ICON = { script: 'mdi:script-text-outline', automation: 'mdi:robot-outline', scene: 'mdi:palette-outline', light: 'mdi:lightbulb-outline',
  switch: 'mdi:toggle-switch-outline', input_boolean: 'mdi:toggle-switch-outline', fan: 'mdi:fan', cover: 'mdi:window-shutter', button: 'mdi:gesture-tap-button',
  input_button: 'mdi:gesture-tap-button', input_select: 'mdi:form-dropdown', select: 'mdi:form-dropdown', binary_sensor: 'mdi:radiobox-marked', sensor: 'mdi:eye-outline',
  media_player: 'mdi:play-network-outline', input_number: 'mdi:numeric', number: 'mdi:numeric' };
/** A trigger's kind: run (script, scene, automation, button, an action), select (a dropdown), toggle (on / off), other (state only). */
function rmKind(t) {
  if (rmIsRun(t)) return 'run';
  const d = rmDomain(t?.entity);
  return RM_SELECTS.includes(d) ? 'select' : RM_TOGGLES.includes(d) ? 'toggle' : 'other';
}
/** What a trigger does, by kind: [role, label]; the first is the default ('' = on and off). */
const RM_ROLES = { run: [['on', 'On'], ['off', 'Off']], toggle: [['', 'On and off'], ['on', 'On only'], ['off', 'Off only'], ['state', 'State only']],
  select: [['', 'On and off'], ['state', 'State only']], other: [['state', 'State only']] };
function rmRole(t) { const opts = RM_ROLES[rmKind(t)], r = t?.role ?? ''; return opts.some(([v]) => v === r) ? r : opts[0][0]; }
/** A trigger with a state is on: its On option (a dropdown), its "on when" value, or on / open / playing. */
function rmTrigOn(hass, t) {
  const st = hass?.states?.[t.entity];
  if (!st || st.state === 'unavailable') return false;
  if (t.on_value !== undefined && t.on_value !== '') return String(st.state) === String(t.on_value);
  return rmKind(t) === 'select' ? false : rmIsOn(st);
}
/** What a list of triggers does now: for On and for Off (lights / switches, dropdown options, scripts), whether any
 *  trigger with a state is on (State only ones decide if there are any), and whether one is unavailable. */
function rmActs(hass, triggers) {
  const S = hass?.states || {};
  const trig = (Array.isArray(triggers) ? triggers : []).filter((t) => t && (t.entity || t.action));
  const used = trig.filter((t) => !t.off), ok = used.filter((t) => !rmDead(hass, t));
  const runs = ok.filter((t) => rmKind(t) === 'run'), tog = ok.filter((t) => rmKind(t) === 'toggle');
  const sels = ok.filter((t) => rmKind(t) === 'select' && rmRole(t) === '');
  const act = {
    on: { ids: tog.filter((t) => ['', 'on'].includes(rmRole(t))).map((t) => t.entity), sels: sels.filter((t) => t.on_value), runs: runs.filter((t) => rmRole(t) === 'on') },
    off: { ids: tog.filter((t) => ['', 'off'].includes(rmRole(t))).map((t) => t.entity), sels: sels.filter((t) => t.off_value), runs: runs.filter((t) => rmRole(t) === 'off') },
  };
  const has = (a) => a.ids.length + a.sels.length + a.runs.length > 0;
  const stateful = ok.filter((t) => rmKind(t) !== 'run'), ind = stateful.filter((t) => rmRole(t) === 'state'), judge = ind.length ? ind : stateful;
  return { trig, used, runs, sw: tog, act, canOn: has(act.on), canOff: has(act.off), stateful: stateful.length > 0,
    on: judge.some((t) => rmTrigOn(hass, t)), warn: used.some((t) => rmDead(hass, t)), S };
}
/** The calls for On or Off: [{domain, service, data}]. */
function rmCalls(act, on) {
  const a = on ? act.on : act.off, out = [];
  if (a.ids.length) out.push({ domain: 'homeassistant', service: on ? 'turn_on' : 'turn_off', data: { entity_id: a.ids } });
  for (const t of a.sels) out.push({ domain: rmDomain(t.entity), service: 'select_option', data: { entity_id: t.entity, option: String(on ? t.on_value : t.off_value) } });
  for (const t of a.runs) {
    if (t.action && /^[a-z_]+\.[a-z0-9_]+$/.test(t.action)) {
      let data = {};
      try { data = typeof t.data === 'string' && t.data.trim() ? JSON.parse(t.data) : (t.data && typeof t.data === 'object' ? t.data : {}); } catch { data = {}; }
      const [d, sv] = t.action.split('.');
      out.push({ domain: d, service: sv, data: { ...(t.entity ? { entity_id: t.entity } : {}), ...data } });
    } else {
      const c = rmEntityCall(t.entity);
      if (c) out.push(c);
    }
  }
  return out;
}
/** A fixed button's (Intermission, End show, Sleep) triggers: its own, or its old "Also run" entity as an On trigger. */
function rmBtnTrig(o) { return Array.isArray(o?.triggers) ? o.triggers : o?.also ? [{ entity: o.also }] : []; }
/** The services the sleep timer may run when it ends (the integration checks the same list). */
const SLEEP_OK = { homeassistant: ['turn_on', 'turn_off'], light: ['turn_on', 'turn_off'], switch: ['turn_on', 'turn_off'], input_boolean: ['turn_on', 'turn_off'],
  fan: ['turn_on', 'turn_off'], cover: ['open_cover', 'close_cover'], input_select: ['select_option'], select: ['select_option'], script: ['turn_on'], scene: ['turn_on'],
  automation: ['trigger'], button: ['press'], input_button: ['press'], input_number: ['set_value'], number: ['set_value'], input_text: ['set_value'], text: ['set_value'] };
/** The .179 on / off state ("On when" / Turn on / Turn off) as triggers (read only: the config changes when edited). */
function rmaNorm(x) {
  const o = x?.onoff;
  if (!o || typeof o !== 'object') return x;
  const { onoff, ...b } = x, add = [], E = o.entity, on = o.on, off = o.off;
  const one = (t, role) => {
    if (!t?.entity) return;
    const d = rmDomain(t.entity), v = t.value ?? '';
    if (RM_SELECTS.includes(d)) add.push({ entity: t.entity, ...(role === 'on' ? { on_value: v } : { off_value: v }) });
    else if (['input_number', 'number', 'input_text', 'text'].includes(d)) add.push({ action: `${d}.set_value`, entity: t.entity, data: { value: v }, role });
    else add.push({ entity: t.entity, ...(RM_RUN_DOMAINS.includes(d) ? { role } : role === 'on' ? { role: 'on' } : { role: 'off' }) });
  };
  if (E && RM_SELECTS.includes(rmDomain(E)) && on?.entity === E && (!off?.entity || off.entity === E)) {
    add.push({ entity: E, ...(on.value ? { on_value: on.value } : o.value ? { on_value: o.value } : {}), ...(off?.value ? { off_value: off.value } : {}) });
  } else {
    if (E && E !== on?.entity && E !== off?.entity) add.push({ entity: E, role: 'state', ...(o.value ? { on_value: o.value } : {}) });
    one(on, 'on'); one(off, 'off');
  }
  for (const t of add) for (const k of Object.keys(t)) if (t[k] === undefined || t[k] === '') delete t[k];
  return { ...b, triggers: [...(Array.isArray(x.triggers) ? x.triggers : []), ...add] };
}
const RM_MODES = [['popup', 'Open popup'], ['toggle', 'Toggle'], ['taphold', 'Tap off, hold on']];
const RM_RUN_HOLD = 3000;   // scripts, scenes and automations: hold 3 s to run (a touch in the dark doesn't)
const rmDomain = (e) => String(e || '').split('.')[0];
const rmIsRun = (t) => !!t?.action || RM_RUN_DOMAINS.includes(rmDomain(t?.entity));
const rmIsOn = (st) => !!st && ['on', 'open', 'playing'].includes(st.state);
const rmDead = (hass, t) => !!t?.entity && (!hass?.states?.[t.entity] || hass.states[t.entity].state === 'unavailable');
/** A remote setup's Additional Buttons: remote_addl, else made from the old Lighting and More buttons settings
 *  (read only: the config itself changes only when the section is edited). get(k): the setup's value of k. */
function rmAddlOf(get) {
  const a = get('remote_addl');
  if (Array.isArray(a)) return a.filter((x) => x && typeof x === 'object').map(rmaNorm);
  const obj = (x) => x && typeof x === 'object';
  const lights = (Array.isArray(get('remote_lights')) ? get('remote_lights') : []).filter(obj);
  const extra = (Array.isArray(get('remote_extra')) ? get('remote_extra') : []).filter(obj);
  const lb = (get('remote_buttons') || {}).lighting || {};
  const hold = (x) => (x.hold_ms !== undefined && x.hold_ms !== '' ? { hold_ms: Math.max(0, Number(x.hold_ms) || 0) } : {});
  const trig = (x) => (x.entity || x.action ? [{ ...(x.entity ? { entity: x.entity } : {}), ...(x.action ? { action: x.action } : {}), ...(x.data ? { data: x.data } : {}) }] : []);
  const one = (x, icon) => ({ name: x.name || '', icon: x.icon || icon, mode: 'toggle', ...hold(x), ...(x.lit ? { lit: x.lit } : {}), triggers: trig(x) });
  const out = [];
  if (get('remote_lights_popup')) {
    if (!lb.hidden && lights.length) out.push({ name: lb.label ?? 'Lighting', icon: lb.icon || 'mdi:lightbulb-outline', mode: 'popup', ...hold(lb), triggers: lights.flatMap(trig) });
  } else if (!lb.hidden) out.push(...lights.map((x) => one(x, 'mdi:lightbulb-outline')));
  out.push(...extra.map((x) => one(x, 'mdi:gesture-tap-button')));
  return out;
}
/** Imported Additional Buttons, checked: known fields only, entity ids that look like entity ids, holds in range.
 *  Accepts an export ({type, buttons}) or a bare list. Returns { buttons, actions: how many use a custom action }. */
function rmaClean(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.buttons) ? raw.buttons : null;
  if (!list) throw new Error("that isn't an export of Additional Buttons");
  const ENT = /^[a-z_]+\.[a-z0-9_]+$/;
  let actions = 0;
  const buttons = list.filter((o) => o && typeof o === 'object' && !Array.isArray(o)).slice(0, 40).map((o) => {
    const b = { name: String(o.name ?? '').slice(0, 60) };
    if (typeof o.icon === 'string' && /^[a-z0-9-]+:[a-z0-9-]+$/.test(o.icon)) b.icon = o.icon;
    b.mode = RM_MODES.some(([m]) => m === o.mode) ? o.mode : 'toggle';
    for (const k of ['hold_ms', 'run_hold_ms']) if (o[k] !== undefined && o[k] !== '' && Number.isFinite(Number(o[k]))) b[k] = Math.max(0, Math.min(10000, Number(o[k])));
    if (typeof o.lit === 'string' && ENT.test(o.lit)) b.lit = o.lit;
    if (o.onoff && typeof o.onoff === 'object') {
      const tv = (t) => (t && typeof t === 'object' && typeof t.entity === 'string' && ENT.test(t.entity)
        ? { entity: t.entity, ...(t.value !== undefined && t.value !== '' ? { value: String(t.value).slice(0, 100) } : {}) } : null);
      const oo = tv(o.onoff) || {};
      for (const k of ['on', 'off']) { const v = tv(o.onoff[k]); if (v) oo[k] = v; }
      b.onoff = oo;
    }
    b.triggers = (Array.isArray(o.triggers) ? o.triggers : []).filter((t) => t && typeof t === 'object').slice(0, 50).map((t) => {
      const r = {};
      if (typeof t.entity === 'string' && ENT.test(t.entity)) r.entity = t.entity;
      if (typeof t.action === 'string' && ENT.test(t.action)) {
        r.action = t.action; actions += 1;
        if (typeof t.data === 'string' || (t.data && typeof t.data === 'object' && !Array.isArray(t.data))) r.data = t.data;
      }
      if (t.off) r.off = true;
      if (['on', 'off', 'state'].includes(t.role)) r.role = t.role;
      for (const k of ['on_value', 'off_value']) if (t[k] !== undefined && t[k] !== '') r[k] = String(t[k]).slice(0, 100);
      return r;
    }).filter((r) => r.entity || r.action);
    return b;
  });
  return { buttons, actions };
}
/** What a light supports: brightness, color temperature (its kelvin range), color. */
function rmLightCaps(st) {
  const m = st?.attributes?.supported_color_modes || [];
  return { bri: m.some((x) => x !== 'onoff'), ct: m.includes('color_temp'), col: m.some((x) => ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'].includes(x)),
    kmin: Number(st?.attributes?.min_color_temp_kelvin) || 2000, kmax: Number(st?.attributes?.max_color_temp_kelvin) || 6500 };
}
/** Run an entity the way its kind runs: a script / scene / automation, a light or switch (toggled), a button. */
function rmEntityCall(entity) {
  const [d] = String(entity || '').split('.');
  if (!d || !/^[a-z_]+\.[a-z0-9_]+$/.test(entity)) return null;
  const svc = { script: ['script', 'turn_on'], scene: ['scene', 'turn_on'], automation: ['automation', 'trigger'], button: ['button', 'press'],
    input_button: ['input_button', 'press'] }[d] || ['homeassistant', 'toggle'];
  return { domain: svc[0], service: svc[1], data: { entity_id: entity } };
}

Object.assign(PlexCenterCard.prototype, {
  // ---------------------------------------------------------------- Demos (the Showtime Remote's demo clips)
  /** The remote TV's demo settings, sequences and live status. */
  _dmLoad(force = false) {
    const tv = this._rmTv();
    if (!tv || !this._hass) return;
    if (!force && this._dm?.tv === tv.id && Date.now() - this._dm.ts < 30000) return;
    ws(this._hass, 'demos', { tv: tv.id }).then((r) => {
      this._dm = { ...r, tv: tv.id, ts: Date.now() };
      this._dmStatus = r.status;
      if (r.settings?.enabled) this._dmSub(tv.id);
      this._rmSig = null; this._renderRemote(); this._dmPaint(true);
    }).catch(() => {});
  },
  _dmSub(tvId) {
    if (this._dmSubTv === tvId) return;
    this._dmUnsub?.then?.((u) => typeof u === 'function' && u()).catch?.(() => {});
    this._dmSubTv = tvId;
    const conn = this._hass?.connection;
    if (!conn?.subscribeMessage) return;
    this._dmUnsub = Promise.resolve(conn.subscribeMessage((st) => {
      const was = this._dmStatus?.state;
      this._dmStatus = st;
      if (st && st.state !== 'idle' && st.sequence) (this._v.dmSkip ||= {})[st.sequence] = new Set(st.skip || []);
      if (st && st.state !== 'idle' && st.sequence && st.keys?.length) (this._v.dmOrder ||= {})[st.sequence] = [...st.keys];
      if (st?.state === 'idle' && was && was !== 'idle') this._v.dmSeqRun = null;
      this._dmPaint();
    }, { type: 'plex_center/demos/subscribe', tv: tvId })).catch(() => null);
  },
  async _dmClips(seq, force = false) {
    const tv = this._rmTv(), key = `${tv?.id}|${seq}`;
    if (!tv) return [];
    if (!force && this._dmClipsBy?.[key]) return this._dmClipsBy[key];
    const busy = (this._dmBusy ||= new Set());
    if (busy.has(key) && !force) return [];
    busy.add(key);
    const r = await ws(this._hass, 'demos/clips', { tv: tv.id, sequence: seq }).catch((e) => { this._toast(`Demos: ${e?.message || e}`); return []; });
    busy.delete(key);
    (this._dmClipsBy ||= {})[key] = r || [];
    this._dmPaint(true);
    return r || [];
  },
  _dmPaint(force = false) {
    const slot = this._root?.querySelector('[data-dmslot]');
    if (!slot) return;
    const html = this._dmPaneHtml();
    if (force || slot.dataset.v !== html) { slot.dataset.v = html; slot.innerHTML = html; this._rmTickNow?.(); }
  },
  /** Clips left out of a sequence: the running demo's (from Home Assistant), else the ones picked here before Play. */
  _dmSkipSet(seq) {
    const st = this._dmStatus;
    if (st && st.state !== 'idle' && st.sequence === seq) return new Set(st.skip || []);
    return ((this._v.dmSkip ||= {})[seq] ||= new Set());
  },
  /** A sequence's clips in this demo's order: the running demo's, else the one picked here before Play. */
  _dmOrdered(seq, list) {
    const st = this._dmStatus, here = st && st.state !== 'idle' && st.sequence === seq;
    const keys = here ? st.keys : this._v.dmOrder?.[seq];
    if (!list || !keys?.length) return list;
    const by = new Map(list.map((c) => [c.key, c])), out = keys.map((k) => by.get(k)).filter(Boolean);
    list.forEach((c) => { if (!keys.includes(c.key)) out.push(c); });
    return out;
  },
  _dmPaneHtml() {
    const d = this._dm, tv = this._rmTv(), admin = !!this._hass?.user?.is_admin;
    if (!d || d.tv !== tv?.id) return '<div class="plc-dm"><div class="plc-dm-msg">Loading…</div></div>';
    const st = this._dmStatus || { state: 'idle' }, running = !!st.state && st.state !== 'idle';
    if (!this._v.dmSeq && running) this._v.dmSeq = st.sequence;
    const seq = this._v.dmSeq || 'all', list = this._dmOrdered(seq, this._dmClipsBy?.[`${tv.id}|${seq}`]);
    // every sequence's clips, for their counts and running times
    if (!d.error) (d.sequences || []).forEach((x) => { if (!this._dmClipsBy?.[`${tv.id}|${x.id}`]) queueMicrotask(() => this._dmClips(x.id)); });
    const secs = (l) => l.reduce((a, c) => a + (Number(c.duration) || 0), 0);
    const mode = this._v.dmMode || 'all', gap = Number(d.settings?.gap_s ?? 3) || 0;
    const tools = admin && cfg(this._c, 'remote_demo_builder') !== false ? '<button class="plc-dm-tb" data-dmbuild title="Make and edit collections, label clips (a full page)"><ha-icon icon="mdi:playlist-edit"></ha-icon>Demo builder</button>' : '';
    const desc = (d.sequences || []).find((x) => x.id === seq)?.summary || '';
    const chips = cfg(this._c, 'remote_demo_picker') === 'chips';
    const seqs = !chips ? `<select class="plc-dm-sel" data-dmseqsel title="Collection">${(d.sequences || []).map((x) => {
      const l = this._dmClipsBy?.[`${tv.id}|${x.id}`], live = running && st.sequence === x.id;
      return `<option value="${esc(x.id)}"${x.id === seq ? ' selected' : ''}>${live ? '▶ ' : ''}${esc(x.title)} · ${l ? `${l.length} · ${fmtTime(secs(l))}` : (x.count ?? '')}</option>`;
    }).join('')}</select>` : (d.sequences || []).map((x) => {
      const l = this._dmClipsBy?.[`${tv.id}|${x.id}`], live = running && st.sequence === x.id;
      return `<button class="plc-dm-chip${x.id === seq ? ' on' : ''}" data-dmseq="${esc(x.id)}">${live ? '<ha-icon icon="mdi:play-circle"></ha-icon>' : ''}${esc(x.title)}<span>${l ? `${l.length} · ${fmtTime(secs(l))}` : (x.count ?? '')}</span></button>`;
    }).join('');
    const here = running && st.sequence === seq, skip = this._dmSkipSet(seq), played = new Set(here ? st.played || [] : []);
    const cur = here ? st.index - 1 : -1;
    const upcoming = !list ? [] : list.map((c, i) => ({ c, i })).filter(({ c, i }) => !skip.has(c.key) && !played.has(c.key) && (here ? i > cur : true));
    const next = here ? upcoming[0]?.c.key : null;
    // the session's time left: the rest of this clip, then every clip still to play, with the gaps
    let sess = '';
    if (here && list && st.mode !== 'loop') {
      const nowLeft = st.ends_at && ['playing', 'gap', 'ending'].includes(st.state) ? Math.max(0, st.ends_at - Date.now() / 1000) : 0;
      const rest = st.mode === 'one' ? [] : upcoming;
      const left = nowLeft + secs(rest.map((x) => x.c)) + gap * rest.length + (st.state === 'ending' ? 0 : Number(d.settings?.last_pause_s ?? 10) || 0);
      sess = `<small class="plc-dm-sess">The demo: about ${fmtTime(Math.round(left))} left · ends at ${esc(endsAt(left, cfg(this._c, 'clock')))}</small>`;
    } else if (here && st.mode === 'loop') sess = '<small class="plc-dm-sess">Looping until stopped</small>';
    const word = { starting: 'Starting', playing: 'Playing', paused: 'Paused', gap: 'Next in', ending: 'Ending in' }[st.state] || st.state;
    const seqName = (d.sequences || []).find((x) => x.id === st.sequence)?.title || '';
    const now = running ? `<div class="plc-dm-now"><div class="plc-dm-nowt"><small>${esc(word)} · clip ${st.index} of ${st.total}${['playing', 'gap', 'ending'].includes(st.state) ? ' · <b data-dmleft></b>' : ''}${seqName && !here ? ` · ${esc(seqName)}` : ''}</small>
        <b>${esc(st.label || st.title || '')}</b>${sess}</div>
      <div class="plc-dm-ctl"><button data-dmctl="previous" title="Previous clip"><ha-icon icon="mdi:skip-previous"></ha-icon></button>
        <button data-dmctl="${st.state === 'paused' ? 'resume' : 'pause'}" title="${st.state === 'paused' ? 'Resume' : 'Pause'}"><ha-icon icon="mdi:${st.state === 'paused' ? 'play' : 'pause'}"></ha-icon></button>
        <button data-dmctl="next" title="Next clip"><ha-icon icon="mdi:skip-next"></ha-icon></button>
        <button data-dmctl="stop" title="Stop the demo"><ha-icon icon="mdi:stop"></ha-icon></button></div></div>` : '';
    const kept = list ? list.filter((c) => !skip.has(c.key)) : [];
    const sum = list ? `<div class="plc-dm-sum"><b>${list.length} clip${list.length === 1 ? '' : 's'}</b> · ${fmtTime(secs(list))}${skip.size ? ` · <span class="out">${skip.size} left out</span> · plays ${fmtTime(secs(kept))}` : ''}
      ${this._v.dmOrder?.[seq] && !here ? '<button class="plc-dm-tb" data-dmorderclear title="Back to the collection\'s order">Reset order</button>' : ''}
      ${skip.size && !here ? '<button class="plc-dm-tb" data-dmskipclear title="Put every clip back">Put all back</button>' : ''}</div>` : '';
    const rows = !list ? '<div class="plc-dm-msg">Loading the clips…</div>' : !list.length ? '<div class="plc-dm-msg">No clips here.</div>'
      : list.map((c, i) => {
        const out = skip.has(c.key), on = here && i === cur, done = !on && played.has(c.key);
        const tag = out ? 'Left out' : on ? word : done ? 'Played' : c.key === next ? 'Up next' : '';
        return `<div class="plc-dm-row${on ? ' on' : ''}${done ? ' done' : ''}${out ? ' out' : ''}"><button class="plc-dm-play" data-dmplay="${i + 1}" title="Play ${esc(c.label || c.title)}">
          <span class="n">${done ? '<ha-icon icon="mdi:check"></ha-icon>' : i + 1}</span><span class="th"${lazyBg(c.poster || c.art)}></span>
          <span class="t"><b>${esc(c.label || c.title)}</b><small>${esc(c.duration ? fmtTime(c.duration) : '')}${tag ? ` · <em>${esc(tag)}</em>` : ''}</small></span><ha-icon icon="mdi:${on ? 'volume-high' : 'play'}"></ha-icon></button>
          <span class="plc-dm-mv"><button data-dmmove="${esc(c.key)}|up"${i ? '' : ' disabled'} title="Earlier in this demo"><ha-icon icon="mdi:chevron-up"></ha-icon></button>
            <button data-dmmove="${esc(c.key)}|down"${i < list.length - 1 ? '' : ' disabled'} title="Later in this demo"><ha-icon icon="mdi:chevron-down"></ha-icon></button></span>
          <button class="plc-dm-skip${out ? ' out' : ''}" data-dmskip="${esc(c.key)}" title="${out ? 'Put back in' : 'Leave out of this demo'}"><ha-icon icon="mdi:${out ? 'plus-circle-outline' : 'minus-circle-outline'}"></ha-icon></button></div>`;
      }).join('');
    const go = here ? 'Start over' : mode === 'one' ? 'Play the first' : skip.size ? `Play ${kept.length}` : 'Play all';
    return `<div class="plc-dm"><div class="plc-dm-head"><h3>Demos</h3><span class="sp"></span>${tools}
        <button class="plc-dm-x" data-dmclose title="Close Demos"><ha-icon icon="mdi:close"></ha-icon></button></div>
      ${d.error ? `<div class="plc-dm-msg bad">${esc(d.error)}</div>` : ''}
      <div class="plc-dm-seqs">${seqs}</div>${desc ? `<p class="plc-dm-desc">${esc(desc)}</p>` : ''}${now}
      <div class="plc-dm-start">${[['one', 'One clip'], ['all', 'Play through'], ['loop', 'Loop']].map(([v, n]) => `<button class="plc-dm-chip${mode === v ? ' on' : ''}" data-dmmode="${v}">${n}</button>`).join('')}
        <span class="sp"></span><button class="plc-dm-go" data-dmplay="1"${list && !kept.length ? ' disabled' : ''}><ha-icon icon="mdi:play"></ha-icon>${go}</button></div>
      ${sum}<div class="plc-dm-list">${rows}</div></div>`;
  },
  _dmClick(e, t) {
    let el;
    const tv = this._rmTv();
    if (t('[data-rmdemos]')) { this._v.rmDemos = !this._v.rmDemos; this._rmSig = null; this._renderRemote(); if (this._v.rmDemos) this._dmLoad(true); return; }
    if (t('[data-dmclose]')) { this._v.rmDemos = false; this._rmSig = null; this._renderRemote(); return; }
    if (t('[data-dmbuild]')) { openDemoBuilder(this._hass, tv, () => { this._dmClipsBy = {}; this._dmLoad(true); }); return; }
    if ((el = t('[data-dmseq]'))) { this._v.dmSeq = el.dataset.dmseq; this._dmPaint(true); return; }
    if ((el = t('[data-dmmode]'))) { this._v.dmMode = el.dataset.dmmode; this._dmPaint(true); return; }
    if ((el = t('[data-dmctl]'))) { this._hass.callService('plex_center', 'demo_control', { tv: tv.id, action: el.dataset.dmctl }).catch((err) => this._toast(`Demo: ${err?.message || err}`)); return; }
    if ((el = t('[data-dmskip]'))) {
      const key = el.dataset.dmskip, seq = this._v.dmSeq || 'all', st = this._dmStatus, set = this._dmSkipSet(seq), out = !set.has(key);
      if (st && st.state !== 'idle' && st.sequence === seq) {
        this._hass.callService('plex_center', 'demo_control', { tv: tv.id, action: `${out ? 'skip' : 'unskip'}:${key}` }).catch((err) => this._toast(`Demo: ${err?.message || err}`));
      } else { if (out) set.add(key); else set.delete(key); this._dmPaint(true); }
      return;
    }
    if ((el = t('[data-dmmove]'))) {
      const [key, dir] = el.dataset.dmmove.split('|'), seq = this._v.dmSeq || 'all', st = this._dmStatus;
      const shown = this._dmOrdered(seq, this._dmClipsBy?.[`${tv.id}|${seq}`]) || [], keys = shown.map((c) => c.key), i = keys.indexOf(key);
      const j = dir === 'up' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= keys.length) return;
      if (st && st.state !== 'idle' && st.sequence === seq) {
        const after = dir === 'up' ? (keys[i - 2] ?? 'first') : keys[i + 1];
        this._hass.callService('plex_center', 'demo_control', { tv: tv.id, action: `move:${key}:${after}` }).catch((err) => this._toast(`Demo: ${err?.message || err}`));
      } else {
        [keys[i], keys[j]] = [keys[j], keys[i]];
        (this._v.dmOrder ||= {})[seq] = keys;
        this._dmPaint(true);
      }
      return;
    }
    if (t('[data-dmorderclear]')) { delete this._v.dmOrder?.[this._v.dmSeq || 'all']; this._dmPaint(true); return; }
    if (t('[data-dmskipclear]')) { (this._v.dmSkip ||= {})[this._v.dmSeq || 'all'] = new Set(); this._dmPaint(true); return; }
    if ((el = t('[data-dmplay]'))) {
      const n = Number(el.dataset.dmplay), seq = this._v.dmSeq || 'all', st = this._dmStatus, set = this._dmSkipSet(seq);
      const list = this._dmOrdered(seq, this._dmClipsBy?.[`${tv.id}|${seq}`]) || [], key = list[n - 1]?.key, go = el.classList.contains('plc-dm-go');
      const order = this._v.dmOrder?.[seq] ? list.map((c) => c.key) : [];
      if (!go && key) set.delete(key);   // a clip picked by hand plays, even if it was left out
      const call = st && st.state !== 'idle' && st.sequence === seq && !go
        ? this._hass.callService('plex_center', 'demo_control', { tv: tv.id, action: String(n) })
        : this._hass.callService('plex_center', 'demo_play', { tv: tv.id, sequence: seq, start: n, mode: this._v.dmMode || 'all', skip: [...set], order });
      call.catch((err) => this._toast(`Demo: ${err?.message || err}`));
      return;
    }
  },
  // ---------------------------------------------------------------- System power (Showtime Remote)
  /** The room's power for the remote's TV: its own Room power entity, else its Easy AV Control room. null: neither. */
  _rmPower() {
    const tv = this._rmTv();
    if (!tv) return null;
    const onMs = Number(cfg(this._c, 'av_hold_ms')) || 0, offMs = Number(cfg(this._c, 'av_off_ms')) || 0;
    if (tv.power_entity) {
      const st = this._hass?.states?.[tv.power_entity];
      if (!st) return null;
      const on = st.state === String(tv.power_on || 'on');
      return { kind: 'own', on, busy: false, label: on ? 'Power off' : 'Power on', sub: on ? 'On' : 'Off', hold: on ? offMs : onMs };
    }
    const r = this._avRoom();
    if (!r) return null;
    const st = this._avState(), v = this._avView, [step, total] = Array.isArray(v?.progress) ? v.progress : [0, 0];
    const busy = ['starting', 'stopping'].includes(st), on = st === 'active';
    const label = on ? 'Power off' : st === 'starting' ? 'Starting…' : st === 'stopping' ? 'Turning off…' : st === 'error' ? 'Failed' : 'Power on';
    const sub = busy && total ? `${step} of ${total}` : on ? (r.activities.find((a) => a.id === v?.activity)?.name || 'On') : st === 'error' ? 'Hold to retry' : r.name;
    return { kind: 'av', on, busy, st, label, sub, hold: busy ? 0 : on ? offMs : onMs };
  },
  _rmPowerHtml(p, where) {
    const hold = p.hold > 0 ? ` data-rmhold="${p.hold}" data-rmlabel="${esc(p.label)}"` : '';
    if (where === 'top') {
      return `<button class="plc-rm-demobtn plc-rm-pwr${p.on ? ' on' : ''}${p.busy ? ' busy' : ''}" data-rmpower${hold} title="${esc(`${p.label} (${p.sub})`)}"><ha-icon icon="mdi:power"></ha-icon><span>${esc(p.label)}</span></button>`;
    }
    return `<button class="plc-rm-btn wide plc-rm-pwr${p.on ? ' lit' : ''}${p.busy ? ' busy' : ''}" data-rmpower${hold}><span class="top"><ha-icon icon="mdi:power"></ha-icon><span class="lbl">${esc(p.label)}</span></span><span class="sub">${esc(p.sub)}</span></button>`;
  },
  _rmPowerPress() {
    const tv = this._rmTv(), p = this._rmPower();
    if (!tv || !p) return;
    if (p.busy) { this._toast(`${p.label} ${p.sub}`); return; }
    const confirmMs = p.on ? Number(cfg(this._c, 'av_off_ms')) : Number(cfg(this._c, 'av_hold_ms'));
    if (!(confirmMs > 0) && !window.confirm(p.on ? 'Turn the room off?' : 'Turn the room on?')) return;
    if (p.kind === 'own') {
      this._hass.callService('plex_center', 'room_power', { tv: tv.id, on: !p.on }).then(() => this._toast(p.on ? 'Turning off' : 'Turning on'))
        .catch((err) => this._toast(`Power: ${err?.message || err}`));
      return;
    }
    if (p.on) { this._avStop(); this._toast('Turning off'); return; }
    const r = this._avRoom();
    if (r.activities.length === 1) { this._avStart(r.activities[0].id); this._toast(`Starting ${r.activities[0].name}`); return; }
    this._rmPop = 'power'; this._rmPaintPop();
  },
  /** The TV the remote controls: the page's (pick another TV and the remote follows). */
  _rmTv() { return this._tv(); },
  /** A per-TV Remote setting (RM_PER_TV): the TV's own when it has its own setup, else the shared one. */
  _rmCfg(k) {
    const b = this._c.remote_tvs?.[this._rmTv()?.id];
    return b ? (b[k] !== undefined ? b[k] : DEFAULTS[k]) : cfg(this._c, k);
  },
  _rmBtn(id) {
    const own = (this._rmCfg('remote_buttons') || {})[id] || {}, [, label, sub, icon, hold] = RM_SLOT[id];
    const holdMs = own.hold_ms !== undefined && own.hold_ms !== '' ? Number(own.hold_ms) : hold ? Number(cfg(this._c, 'remote_hold_ms')) : 0;
    const trigd = ['intermission', 'endshow', 'sleep'].includes(id);
    return { id, label: own.label ?? label, sub: own.sub ?? sub, ownSub: own.sub !== undefined, icon: own.icon || icon, also: trigd ? '' : own.also || '',
      hold: Math.max(0, holdMs || 0), hidden: own.hidden ?? RM_HIDDEN_DEFAULT.includes(id), ...(trigd ? { acts: rmActs(this._hass, rmBtnTrig(own)) } : {}) };
  },
  /** The remote TV's Additional Buttons, each with what it uses now (in use and there), whether it's lit, its hold. */
  /** The remote TV's Additional Buttons, each with what it does now: its triggers in use (and there) by what they do
   *  on the way on and off, whether it's lit (any trigger with a state is on; State only ones decide if there are any),
   *  and its hold. */
  _rmAddl() {
    const S = this._hass?.states || {}, defHold = Number(cfg(this._c, 'remote_hold_ms')) || 0;
    return rmAddlOf((k) => this._rmCfg(k)).map((x, i) => {
      const a = rmActs(this._hass, x.triggers);
      const on = a.on || (!!x.lit && rmIsOn(S[x.lit]));
      const mode = RM_MODES.some(([m]) => m === x.mode) ? x.mode : 'toggle';
      const def = mode === 'popup' ? 0 : a.runs.length ? RM_RUN_HOLD : mode === 'taphold' ? 1000 : defHold;   // opening a popup changes nothing: a tap
      let hold = x.hold_ms !== undefined && x.hold_ms !== '' ? Math.max(0, Number(x.hold_ms) || 0) : def;
      if (mode === 'taphold' && hold < 300) hold = 1000;   // the hold is what turns it on
      const runHold = x.run_hold_ms !== undefined && x.run_hold_ms !== '' ? Math.max(0, Number(x.run_hold_ms) || 0) : RM_RUN_HOLD;
      return { ...x, ...a, i, mode, hold, runHold, on, swOn: on };
    });
  },
  _openRemote() {
    this._v.remote = true; this._rmPop = null; this._rmSig = null;
    this._dmLoad();
    this._rmAwake();
    this._renderRemote(true);
    this._fetchSleep();
  },
  _closeRemote() {
    this._v.remote = false; this._rmPop = null;
    clearTimeout(this._rmIdleT); clearInterval(this._rmTickT); clearInterval(this._rmSleepT);
    this._rmLock?.release?.().catch?.(() => {}); this._rmLock = null;
    this._renderRemote(true);
  },
  /** Keep the screen on while the remote is open (the browser's Wake Lock: only on HTTPS). */
  async _rmAwake() {
    if (!cfg(this._c, 'remote_keep_awake') || !navigator.wakeLock || !window.isSecureContext) return;
    try { this._rmLock = await navigator.wakeLock.request('screen'); } catch { this._rmLock = null; }
    if (!this._rmVis) {
      this._rmVis = () => { if (this._v.remote && document.visibilityState === 'visible') this._rmAwake(); };
      document.addEventListener('visibilitychange', this._rmVis);
    }
  },
  /** Blackout: after remote_blackout_s without a touch the screen goes black; the first tap only wakes it. */
  _rmActive() {
    clearTimeout(this._rmIdleT);
    const box = this._root?.querySelector('.plc-remote');
    if (!box) return;
    box.classList.remove('black');
    if (!cfg(this._c, 'remote_blackout')) return;
    this._rmIdleT = setTimeout(() => { this._root?.querySelector('.plc-remote')?.classList.add('black'); this._rmPop = null; this._rmPaintPop(); },
      Math.max(5, Number(cfg(this._c, 'remote_blackout_s')) || 30) * 1000);
  },
  _rmBtnHtml(b, cls = '', extra = '') {
    if (b.hidden) return '';
    return `<button class="plc-rm-btn ${cls}" data-rm="${b.id}" data-rmhold="${b.hold}" data-rmlabel="${esc(b.label || b.id)}">${extra || `<span class="top">
      <ha-icon icon="${esc(b.icon)}"></ha-icon>${b.label ? `<span class="lbl">${esc(b.label)}</span>` : ''}</span>${b.sub ? `<span class="sub">${esc(b.sub)}</span>` : ''}`}</button>`;
  },
  _rmAddlHtml(x) {
    const icon = x.icon || (x.mode === 'popup' ? 'mdi:lightbulb-group-outline' : x.sw.length ? 'mdi:lightbulb-outline' : 'mdi:gesture-tap-button');
    return `<button class="plc-rm-btn${x.on ? ' lit' : ''}" data-rmitem="addl|${x.i}" data-rmhold="${x.hold}"${x.mode === 'taphold' ? ' data-rmdual' : ''} data-rmlabel="${esc(x.name || 'it')}">
      ${x.warn ? '<i class="plc-rm-warn" title="Something it uses is unavailable"></i>' : ''}<span class="top"><ha-icon icon="${esc(icon)}"></ha-icon></span>
      <span class="sub">${esc(x.name || x.trig[0]?.entity || '?')}</span></button>`;
  },
  /** An Open popup button's popup: a Run button per script / scene / automation (held), then one set of controls for
   *  all its lights and switches, showing only what the lights support; a slider applies when you let go. */
  _rmAddlPopHtml(x) {
    const S = this._hass.states, nm = (e) => S[e]?.attributes?.friendly_name || e;
    const runs = x.trig.map((t, j) => [t, j]).filter(([t]) => !t.off && rmKind(t) === 'run');
    const sws = x.used.filter((t) => rmKind(t) !== 'run');
    const runHtml = runs.length ? `<div class="plc-rm-popgrid three">${runs.map(([t, j]) => {
      const dead = rmDead(this._hass, t), name = t.entity ? nm(t.entity) : t.action;
      return `<button class="plc-rm-btn${dead ? ' dead' : ''}" data-rmrun="${x.i}|${j}"${dead ? ' disabled' : ` data-rmhold="${x.runHold}"`} data-rmlabel="${esc(name)}">
        <span class="top"><ha-icon icon="${esc(RM_DOM_ICON[rmDomain(t.entity)] || 'mdi:play')}"></ha-icon></span><span class="sub">${esc(name)}</span></button>`;
    }).join('')}</div>` : '';
    if (!sws.length && x.canOff) {   // scripts for on and off, no state
      return `${runHtml}<div class="plc-rm-lights"><div class="plc-rm-lrow"><button class="plc-rm-btn" data-rmlset="${x.i}|on"><span class="lbl">On</span></button>
        <button class="plc-rm-btn" data-rmlset="${x.i}|off"><span class="lbl">Off</span></button></div></div>`;
    }
    if (!sws.length) return runHtml || '<p class="plc-rm-empty">Nothing in use: pick its triggers in the card editor (Showtime Remote → Additional Buttons).</p>';
    const lights = x.sw.filter((t) => rmDomain(t.entity) === 'light' && rmRole(t) !== 'state').map((t) => S[t.entity]).filter(Boolean);
    const caps = lights.map(rmLightCaps), ref = lights.find((l) => rmIsOn(l)) || lights[0], a = ref?.attributes || {};
    const kmin = Math.min(...caps.filter((c) => c.ct).map((c) => c.kmin), 6500), kmax = Math.max(...caps.filter((c) => c.ct).map((c) => c.kmax), 2000);
    const range = (k, label, min, max, v, step = 1) => `<label class="plc-rm-range ${k}"><span>${label}</span>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${Math.round(Math.max(min, Math.min(max, v)))}" data-rmlrange="${x.i}|${k}"></label>`;
    return `${runHtml}<div class="plc-rm-lights">
      <div class="plc-rm-lrow"><button class="plc-rm-btn${x.swOn ? ' lit' : ''}" data-rmlset="${x.i}|on"><span class="lbl">On</span></button>
        <button class="plc-rm-btn${x.stateful && !x.on ? ' lit' : ''}" data-rmlset="${x.i}|off"><span class="lbl">Off</span></button></div>
      ${caps.some((c) => c.bri) ? range('bri', 'Brightness', 1, 100, a.brightness ? (a.brightness / 255) * 100 : 100) : ''}
      ${caps.some((c) => c.ct) ? range('ct', 'Warm – cool', kmin, kmax, Number(a.color_temp_kelvin) || (kmin + kmax) / 2, 50) : ''}
      ${caps.some((c) => c.col) ? range('hue', 'Color', 0, 360, a.hs_color?.[0] ?? 30) : ''}
      <div class="plc-rm-lnames">${sws.map((t) => `<span class="${rmDead(this._hass, t) ? 'dead' : rmIsOn(S[t.entity]) ? 'on' : ''}">${esc(nm(t.entity))}</span>`).join('')}</div></div>`;
  },
  _renderRemote(force = false) {
    const slot = this._root?.querySelector('.plc-remote-slot');
    if (!slot) return;
    if (!this._v.remote) { slot.innerHTML = ''; return; }
    const tv = this._rmTv(), np = tv ? nowPlaying(this._hass, tv, this._c) : null, live = !!np?.live, playing = live && np.st.state === 'playing';
    const addl = this._rmAddl(), S0 = this._hass.states;
    const litSig = addl.map((x) => [x.on, x.warn, x.hold, x.name, x.icon, x.mode]);
    const popX = String(this._rmPop || '').startsWith('addl:') ? addl[Number(this._rmPop.slice(5))] : null;
    const popSig = popX ? popX.trig.map((t) => { const st = S0[t.entity]; return [t.entity, t.off, st?.state, st?.attributes?.brightness, st?.attributes?.color_temp_kelvin, st?.attributes?.hs_color]; }) : null;
    const demosOn = !!(this._dm?.tv === tv?.id && this._dm?.settings?.enabled);
    const pw = this._rmPower(), pwPos = cfg(this._c, 'remote_power');
    const sig = JSON.stringify([pw && pwPos, pw?.label, pw?.sub, demosOn, demosOn && this._v.rmDemos, live, playing, np?.title, np?.sub, litSig, popSig, this._rmPop, this._sleep?.[tv?.id], cfg(this._c, 'remote_font'), JSON.stringify(this._c.remote_buttons || {}), addl.length, tv?.id]);
    if (!force && sig === this._rmSig) return;
    if (!force && this._hold?.el?.closest?.('.plc-remote')) { this._rmDeferred = true; return; }   // after the hold
    this._rmSig = sig;
    const both = String(cfg(this._c, 'remote_skip')) === 'both';
    const b = (id) => this._rmBtn(id), step = both ? 10 : Number(cfg(this._c, 'remote_skip')) || 10;
    const state = live ? (playing ? 'Now playing' : 'Paused') : 'Standing by';
    const title = live ? np.title : (cfg(this._c, 'remote_idle_title') || 'Now showing');
    const sl = this._sleep?.[tv?.id];
    const sleepSub = !sl ? 'Off' : sl.mode === 'after' ? 'After this' : `${Math.max(1, Math.round((sl.at * 1000 - Date.now()) / 60000))} min`;
    const play = b('play'), playBtn = `<button class="plc-rm-play" data-rm="play" data-rmhold="${play.hold}" data-rmlabel="${playing ? 'Pause' : 'Play'}"><ha-icon icon="mdi:${playing ? 'pause' : 'play'}"></ha-icon></button>`;
    const skip = (id, dir, st = step) => { const s = b(id); return `<button class="plc-rm-skip${st === 30 && both ? ' big' : ''}" data-rm="${id}" data-rmstep="${st}" data-rmhold="${s.hold}" data-rmlabel="${dir}${st} s"><ha-icon icon="${esc(s.icon)}"></ha-icon><span>${st}s</span></button>`; };
    const rightHtml = addl.map((x) => this._rmAddlHtml(x)).join('');
    const px = (k) => Math.max(6, Number(cfg(this._c, k)) || DEFAULTS[k]);
    const sizes = `--rm-lbl:${px('remote_label_px')}px;--rm-sub:${px('remote_sub_px')}px;--rm-ic:${px('remote_icon_px')}px;--rm-ttl:${px('remote_title_px')}px`;
    slot.innerHTML = `<div class="plc-remote${cfg(this._c, 'remote_font') === 'condensed' ? ' condensed' : ''}${demosOn && this._v.rmDemos ? ' demos' : ''}" style="${sizes}" data-rmroot>
      <div class="plc-rm-head"><div class="plc-rm-ttl"><div class="plc-rm-eyebrow">${esc(state)}${tv ? ` · ${esc(tvLabel(tv))}` : ''}</div>
        <div class="plc-rm-title">${esc(title)}</div>${live && np.sub ? `<div class="plc-rm-sub">${esc(np.sub)}</div>` : ''}</div>
        <div class="plc-rm-ends"><span>Ends at</span><b data-rmends>--:--</b></div>
        ${pw && pwPos === 'top' ? this._rmPowerHtml(pw, 'top') : ''}
        ${demosOn ? `<button class="plc-rm-demobtn${this._v.rmDemos ? ' on' : ''}" data-rmdemos title="Demo clips"><ha-icon icon="mdi:filmstrip-box-multiple"></ha-icon><span>Demos</span></button>` : ''}
        <button class="plc-rm-x" data-rmclose title="Close the remote"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="plc-rm-bar"><i data-rmbar></i></div>
      <div class="plc-rm-grid">
        <div class="plc-rm-left">${this._rmBtnHtml(b('vol_up'), 'vol')}${this._rmBtnHtml(b('mute'), 'mute')}${this._rmBtnHtml(b('vol_down'), 'vol')}</div>
        <div class="plc-rm-center"><div class="plc-rm-ctl${both ? ' both' : ''}">${both ? `${skip('back', '−', 30)}${skip('back', '−', 10)}${playBtn}${skip('fwd', '+', 10)}${skip('fwd', '+', 30)}` : `${skip('back', '−')}${playBtn}${skip('fwd', '+')}`}</div>
          ${live ? `<div class="plc-rm-seek"><span data-rmpos>0:00</span><div class="plc-rm-track" data-rmseek><i data-rmfill></i><b data-rmknob></b></div><span data-rmdur>${esc(fmtTime(Number(np.st.attributes.media_duration) || 0))}</span></div>` : ''}
          ${(() => {
            const ep = live && (this._sessionFor(tv)?.type === 'episode' || /^S\d+ · E\d+/.test(np.sub || ''));
            const tools = RM_TOOLS.map((id) => b(id)).filter((x) => !x.hidden && (x.id !== 'next' || ep) && (live || x.id === 'nav'));
            return `<div class="plc-rm-tools"><span data-rmskipmk></span>${tools.map((x) => `<button class="plc-rm-tool${this._rmPop === x.id ? ' on' : ''}" data-rm="${x.id}" data-rmhold="${x.hold}" data-rmlabel="${esc(x.label)}">
              <ha-icon icon="${esc(x.icon)}"></ha-icon><span>${esc(x.label)}</span></button>`).join('')}</div>`;
          })()}</div>
        <div class="plc-rm-right lights${addl.length > 5 ? ' two' : ''}">${rightHtml}</div>
        <div class="plc-rm-bottom">${(() => { const im = b('intermission'), paused = live && np.st.state === 'paused';
          return this._rmBtnHtml({ ...im, sub: im.ownSub ? im.sub : (paused ? 'Resume' : im.sub) }, `wide${paused ? ' lit' : ''}`); })()}${this._rmBtnHtml(b('endshow'), 'wide')}
          ${this._rmBtnHtml({ ...b('sleep'), sub: sleepSub }, `wide${sl ? ' lit' : ''}`)}${pw && pwPos === 'bottom' ? this._rmPowerHtml(pw, 'bottom') : ''}</div>
      </div>
      <div class="plc-rm-popslot"></div>${demosOn && this._v.rmDemos ? '<div class="plc-rm-demoslot" data-dmslot></div>' : ''}
      <div class="plc-rm-black" data-rmwake><span class="plc-rm-clock" data-rmclock></span></div></div>`;
    this._rmPaintPop();
    this._dmPaint(true);
    this._rmTickNow();
    clearInterval(this._rmTickT); this._rmTickT = setInterval(whenShown(() => this._rmTickNow()), 1000);
    if (force) this._rmActive();
  },
  /** Ends at, the progress line and the blackout clock (every second while the remote is open). */
  _rmTickNow() {
    const box = this._root?.querySelector('.plc-remote');
    if (!box) { clearInterval(this._rmTickT); return; }
    const tv = this._rmTv(), np = tv ? nowPlaying(this._hass, tv, this._c) : null;
    const d = Number(np?.st?.attributes?.media_duration) || 0, p = np?.live ? livePosition(np.st) ?? 0 : 0;
    const ends = np?.live && d ? endsAt(d - p, cfg(this._c, 'clock')) : '--:--';
    const e = box.querySelector('[data-rmends]'); if (e) e.textContent = ends;
    const dl = box.querySelector('[data-dmleft]'), at = this._dmStatus?.ends_at;
    if (dl) dl.textContent = at ? fmtTime(Math.max(0, Math.round(at - Date.now() / 1000))) : '';
    const bar = box.querySelector('[data-rmbar]'); if (bar) bar.style.width = d ? `${Math.min(100, (p / d) * 100)}%` : '0';
    const sp = this._rmSeekTo ?? (this._rmHeld && Date.now() - this._rmHeld.at < 20000 && Math.abs(p - this._rmHeld.to) > 15 ? this._rmHeld.to : p);
    if (this._rmHeld && Math.abs(p - this._rmHeld.to) <= 15) this._rmHeld = null;
    const pct = d ? `${Math.min(100, (sp / d) * 100)}%` : '0';
    const fill = box.querySelector('[data-rmfill]'), knob = box.querySelector('[data-rmknob]');
    if (fill) fill.style.width = pct; if (knob) knob.style.left = pct;
    const pos = box.querySelector('[data-rmpos]'); if (pos) pos.textContent = fmtTime(sp);
    const mk = box.querySelector('[data-rmskipmk]');
    if (mk && np?.live) {
      this._markersFor(np);
      const sk = markerSkip(this._mk?.tv === tv?.id ? this._mk : null, p, d);
      const html = sk ? `<button class="plc-rm-tool accent" data-rmseekto="${Math.round(sk.to)}"><ha-icon icon="mdi:skip-forward"></ha-icon><span>${esc(sk.label)}</span></button>` : '';
      if (mk.dataset.v !== html) { mk.dataset.v = html; mk.innerHTML = html; }
    }
    const c = box.querySelector('[data-rmclock]');
    if (c) {
      const now = new Date(), t = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: cfg(this._c, 'clock') !== '24' });
      c.textContent = cfg(this._c, 'remote_blackout_style') === 'clock' ? (np?.live && d ? `${t} · ends ${ends}` : t) : '';
      const m = now.getMinutes();   // drift slowly so nothing burns in
      c.style.transform = `translate(${(m * 37) % 60 - 30}vw, ${(m * 23) % 50 - 25}vh)`;
    }
  },
  _rmPaintPop() {
    const box = this._root?.querySelector('.plc-rm-popslot');
    if (!box) return;
    if (!this._rmPop) { box.innerHTML = ''; return; }
    const tv = this._rmTv(), sl = this._sleep?.[tv?.id];
    const head = (t) => `<div class="plc-rm-pophead"><span>${esc(t)}</span><button class="plc-rm-x small" data-rmpopx title="Close"><ha-icon icon="mdi:close"></ha-icon></button></div>`;
    const hold = Number(cfg(this._c, 'remote_hold_ms'));
    if (this._rmPop === 'power') {
      const r = this._avRoom();
      if (!r) { this._rmPop = null; box.innerHTML = ''; return; }
      box.innerHTML = `<div class="plc-rm-pop">${head(`Turn on ${r.name}`)}<div class="plc-rm-popgrid">${r.activities.map((a) => `<button class="plc-rm-btn" data-rmavstart="${esc(a.id)}">
        <span class="top"><ha-icon icon="${esc(a.icon || 'mdi:play')}"></ha-icon></span><span class="lbl">${esc(a.name)}</span></button>`).join('')}</div></div>`;
      return;
    }
    if (this._rmPop === 'sleep') {
      const opt = (v, l, sub = '') => `<button class="plc-rm-btn" data-rmsleep="${v}" data-rmhold="${hold}" data-rmlabel="${esc(l)}"><span class="lbl">${esc(l)}</span>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</button>`;
      box.innerHTML = `<div class="plc-rm-pop">${head('Turn the room off')}<div class="plc-rm-popgrid">${opt('after', 'After this', 'When it ends')}
        ${(Array.isArray(this._c.remote_sleep_min) && this._c.remote_sleep_min.length ? this._c.remote_sleep_min : [30, 60, 90]).map((m) => opt(m, `${m} min`)).join('')}
        ${sl ? opt('off', 'Cancel', 'Keep it on') : ''}</div></div>`;
      return;
    }
    if (this._rmPop === 'nav') {
      const k = (key, icon, label, cls = '') => `<button class="plc-rm-btn ${cls}" data-rmkey="${key}" title="${esc(label)}"><span class="top"><ha-icon icon="${icon}"></ha-icon></span>${cls.includes('ok') ? '<span class="lbl">OK</span>' : ''}</button>`;
      box.innerHTML = `<div class="plc-rm-pop">${head('Navigate')}<div class="plc-rm-nav">
        ${k('back', 'mdi:arrow-u-left-top', 'Back')}${k('up', 'mdi:chevron-up', 'Up')}${k('home', 'mdi:home-outline', 'Home')}
        ${k('left', 'mdi:chevron-left', 'Left')}${k('select', 'mdi:circle-medium', 'OK', 'ok')}${k('right', 'mdi:chevron-right', 'Right')}
        ${k('info', 'mdi:information-outline', 'Info')}${k('down', 'mdi:chevron-down', 'Down')}${k('captions', 'mdi:subtitles-outline', 'Subtitles')}</div></div>`;
      return;
    }
    if (this._rmPop === 'next') { box.innerHTML = `<div class="plc-rm-pop plc-rm-addl">${head('Next episode')}${this._rmNextHtml()}</div>`; return; }
    const x = String(this._rmPop).startsWith('addl:') ? this._rmAddl()[Number(String(this._rmPop).slice(5))] : null;
    if (!x) { this._rmPop = null; box.innerHTML = ''; return; }
    box.innerHTML = `<div class="plc-rm-pop plc-rm-addl">${head(x.name || 'Buttons')}${this._rmAddlPopHtml(x)}</div>`;
  },
  /** The seek bar under Play: drag (or tap) to a time; it seeks when you let go. */
  _rmScrub(e) {
    const track = e.target.closest?.('[data-rmseek]');
    if (!track) return false;
    const tv = this._rmTv(), np = tv && nowPlaying(this._hass, tv, this._c), d = Number(np?.st?.attributes?.media_duration) || 0;
    if (!d) return true;
    const at = (ev) => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * d; };
    this._rmSeekTo = at(e); this._rmTickNow();
    const move = (ev) => { this._rmSeekTo = at(ev); this._rmTickNow(); };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const to = this._rmSeekTo; this._rmSeekTo = null; this._rmHeld = { to, at: Date.now() };
      this._hass.callService('plex_center', 'control', { tv: tv.id, action: 'seek', value: to }).catch((err) => this._toast(`seek: ${err?.message || err}`));
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
    return true;
  },
  /** Run an action for the remote: the main one, then its "also run" entity. */
  async _rmCall(domain, service, data) {
    try { await this._hass.callService(domain, service, data); } catch (e) { this._toast(`${domain}.${service}: ${e?.message || e}`); }
  },
  async _rmRun(item) {
    if (item.action && /^[a-z_]+\.[a-z0-9_]+$/.test(item.action)) {
      const [d, s] = item.action.split('.');
      let data = {};
      try { data = typeof item.data === 'string' && item.data.trim() ? JSON.parse(item.data) : (item.data || {}); } catch { this._toast(`${item.name}: its data isn't JSON`); return; }
      await this._rmCall(d, s, { ...(item.entity ? { entity_id: item.entity } : {}), ...data });
      return;
    }
    const call = rmEntityCall(item.entity);
    if (!call) { this._toast(`${item.name || 'This button'} has nothing to run yet (card editor → Showtime Remote)`); return; }
    await this._rmCall(call.domain, call.service, call.data);
  },
  async _rmPress(id, stepAt) {
    const tv = this._rmTv();
    if (!tv) return;
    const b = this._rmBtn(id), step = Number(stepAt) || Number(cfg(this._c, 'remote_skip')) || 10;
    const ctl = (action, value) => this._hass.callService('plex_center', 'control', { tv: tv.id, action, ...(value != null ? { value } : {}) })
      .catch((err) => this._toast(`${action}: ${err?.message || err}`));
    const playing = nowPlaying(this._hass, tv, this._c)?.st?.state === 'playing';
    switch (id) {
      case 'vol_up': await ctl('volume_up'); break;
      case 'vol_down': await ctl('volume_down'); break;
      case 'mute': await ctl('mute'); break;
      case 'back': await ctl('skip', -step); break;
      case 'fwd': await ctl('skip', step); break;
      case 'play': await ctl(playing ? 'pause' : 'play'); break;
      case 'intermission': {   // a toggle: pause and its On triggers; while paused, resume and its Off triggers
        const st = nowPlaying(this._hass, tv, this._c)?.st?.state;
        if (st === 'paused') { await ctl('play'); await this._rmTurn(b.acts, false); } else { if (playing) await ctl('pause'); await this._rmTurn(b.acts, true); }
        return;
      }
      case 'endshow': await ctl('stop'); await this._rmTurn(b.acts, true); return;
      case 'subs': await ctl('captions'); return;
      case 'info': await ctl('info'); return;
      case 'nav': this._rmPop = this._rmPop === 'nav' ? null : 'nav'; this._rmPaintPop(); return;
      case 'next': if (this._rmPop === 'next') { this._rmPop = null; this._rmPaintPop(); return; } this._rmPop = 'next'; this._rmNextLoad(); return;
      case 'sleep': this._rmPop = this._rmPop === 'sleep' ? null : 'sleep'; this._rmPaintPop(); return;
      case 'full': this._closeRemote(); this._showPlaying(tv); return;
      default: break;
    }
    if (b.also) await this._rmRun({ entity: b.also, name: b.label });
  },
  /** An Additional Button. Toggle: if any of its lights / switches is on, all go off; else they go on and its scripts,
   *  scenes and automations run. Tap off, hold on: a tap turns them off, the hold turns them on and runs the rest. */
  async _rmAddlPress(i, how) {
    const x = this._rmAddl()[i];
    if (!x) return;
    if (x.mode === 'popup') { this._rmPop = this._rmPop === `addl:${i}` ? null : `addl:${i}`; this._rmPaintPop(); return; }
    if (!x.used.length) { this._toast(`${x.name || 'This button'} has nothing to run yet (card editor → Showtime Remote → Additional Buttons)`); return; }
    if (!x.canOn && !x.canOff) { this._toast(`${x.name || 'This button'}: what it uses is unavailable, or only shows a state`); return; }
    if (x.mode === 'taphold') {
      if (how === 'on') await this._rmTurn(x, true); else if (x.canOff) await this._rmTurn(x, false);
      else this._toast(`Hold ${x.name || 'it'} for ${Math.round(x.hold / 100) / 10} s to turn it on`);
      return;
    }
    await this._rmTurn(x, !(x.on && x.canOff));   // no state: always On
  },
  /** On or off: its lights and switches, its dropdowns' On / Off options, and its scripts / scenes / automations for that way. */
  async _rmTurn(x, on) {
    await Promise.all(rmCalls(x.act, on).map((c) => this._rmCall(c.domain, c.service, c.data)));
  },
  /** Next episode: what's after the episode playing (the rest of its season, then the next season's first). */
  async _rmNextLoad() {
    const tv = this._rmTv(), sess = this._sessionFor(tv);
    this._rmNext = { loading: true }; this._rmNextSel = 0; this._rmPaintPop();
    try {
      if (!sess?.key || sess.type !== 'episode') throw new Error('No episode is playing on this TV');
      const it = await cached(this._hass, `item:${tv.id}:${sess.key}`, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: sess.key }));
      let list = [];
      const sk = it.season_key || sess.season_key;
      if (sk) {
        const season = await cached(this._hass, `item:${tv.id}:${sk}`, REFRESH_MS, () => ws(this._hass, 'item', { tv: tv.id, key: sk }));
        const eps = season?.episodes || [], at = eps.findIndex((e) => e.key === sess.key);
        list = at >= 0 ? eps.slice(at + 1) : eps.filter((e) => Number(e.episode) > Number(it.episode));
      }
      if (!list.length && it.next) list = [it.next];
      this._rmNext = { list, show: it.show || sess.show };
    } catch (e) { this._rmNext = { err: e?.message || String(e) }; }
    if (this._rmPop === 'next') this._rmPaintPop();
  },
  _rmNextHtml() {
    const n = this._rmNext || {};
    if (n.loading) return '<p class="plc-rm-empty">Finding the next episodes…</p>';
    if (n.err) return `<p class="plc-rm-empty">${esc(n.err)}</p>`;
    if (!n.list?.length) return '<p class="plc-rm-empty">This is the last episode.</p>';
    const sel = Math.min(this._rmNextSel || 0, n.list.length - 1), e = n.list[sel], hold = Number(cfg(this._c, 'remote_hold_ms')) || 0;
    const img = (x) => (x.still || x.art || x.poster ? ` style="background-image:url('${cssUrl(x.still || x.art || x.poster)}')"` : '');
    return `<div class="plc-rm-next"><div class="plc-rm-next-img"${img(e)}></div>
        <div class="plc-rm-next-txt"><div class="plc-rm-next-se">S${esc(e.season ?? '')} · E${esc(e.episode ?? '')}${e.duration ? ` · ${esc(fmtRun(e.duration))}` : ''}</div>
          <div class="plc-rm-next-t">${esc(e.title || '')}</div>${e.summary ? `<div class="plc-rm-next-sum">${esc(e.summary)}</div>` : ''}</div></div>
      <button class="plc-rm-btn plc-rm-next-play" data-rmnextplay="${sel}" data-rmhold="${hold}" data-rmlabel="Play ${esc(e.title || 'it')}"><span class="top"><ha-icon icon="mdi:play"></ha-icon><span class="lbl">Play</span></span></button>
      ${n.list.length > 1 ? `<div class="plc-rm-next-list">${n.list.map((x, k) => `<button class="plc-rm-next-row${k === sel ? ' on' : ''}" data-rmnextsel="${k}">
        <span class="i"${img(x)}></span><span class="t">${esc(`E${x.episode ?? ''} · ${x.title || ''}`)}</span>${x.watched ? '<ha-icon icon="mdi:check"></ha-icon>' : ''}</button>`).join('')}</div>` : ''}`;
  },
  /** The popup's On / Off and its sliders (applied when you let go): to every light that supports it, in its range. */
  async _rmLightSet(i, k, v) {
    const x = this._rmAddl()[i];
    if (!x) return;
    if (k === 'on' || k === 'off') { await this._rmTurn(x, k === 'on'); return; }
    const ls = x.sw.filter((t) => rmDomain(t.entity) === 'light' && rmRole(t) !== 'state').map((t) => this._hass.states[t.entity]).filter(Boolean);
    const with_ = (f) => ls.filter((st) => f(rmLightCaps(st))).map((st) => st.entity_id);
    if (k === 'bri') { const ids = with_((c) => c.bri); if (ids.length) await this._rmCall('light', 'turn_on', { entity_id: ids, brightness_pct: Math.round(v) }); }
    else if (k === 'hue') { const ids = with_((c) => c.col); if (ids.length) await this._rmCall('light', 'turn_on', { entity_id: ids, hs_color: [Math.round(v), 100] }); }
    else if (k === 'ct') {
      await Promise.all(ls.filter((st) => rmLightCaps(st).ct).map((st) => {
        const c = rmLightCaps(st);
        return this._rmCall('light', 'turn_on', { entity_id: st.entity_id, color_temp_kelvin: Math.round(Math.max(c.kmin, Math.min(c.kmax, v))) });
      }));
    }
  },
  async _rmSleepSet(v) {
    const tv = this._rmTv();
    if (!tv) return;
    const b = this._rmBtn('sleep');
    const ok = (c) => (SLEEP_OK[c.domain] || []).includes(c.service);
    const run = v === 'off' ? [] : rmCalls(b.acts.act, true).filter(ok);
    const data = v === 'after' ? { after: true } : v === 'off' ? {} : { minutes: Number(v) };
    try {
      await this._hass.callService('plex_center', 'sleep_timer', { tv: tv.id, ...data, ...(run.length ? { run } : {}) });
      if (v === 'off') await this._rmTurn(b.acts, false);
      this._toast(v === 'off' ? 'Sleep timer off' : v === 'after' ? `${tvLabel(tv)} turns off when this ends` : `${tvLabel(tv)} turns off in ${v} min`);
    } catch (e) { this._toast(`Sleep timer: ${e?.message || e}`); }
    this._rmPop = null;
    await this._fetchSleep();
  },
  async _fetchSleep() {
    try { this._sleep = await ws(this._hass, 'sleep_timers'); } catch { this._sleep = {}; }
    this._renderRemote();
    clearInterval(this._rmSleepT);
    if (this._v.remote) this._rmSleepT = setInterval(whenShown(() => this._fetchSleep()), 30000);
  },
  /** Auto open: the remote comes up remote_auto_s after a title starts on its TV (on the screens / TVs chosen). */
  _rmAuto() {
    // a show STARTS on a TV: what each TV plays is tracked, so switching the page to a TV that's already playing isn't
    // a start; only a start on the page's TV opens it (a show starting on another TV doesn't)
    const first = this._rmSeen === undefined, seen = (this._rmSeen ||= {});
    let key = null;
    for (const t of this._tvs()) {
      const n = nowPlaying(this._hass, t, this._c), k = n?.live ? n.title : null;
      if (k !== seen[t.id] && !first && k && t.id === this._rmTv()?.id) key = `${t.id}|${k}`;
      seen[t.id] = k;
    }
    if (!key) return;   // first look (already playing when the card loaded), nothing new, or another TV
    const tv = this._rmTv();
    clearTimeout(this._rmAutoT);
    if (this._v.remote || !cfg(this._c, 'remote_auto_open')) return;
    const scr = this._c.remote_auto_screens, tvs = this._c.remote_auto_tvs;
    if (Array.isArray(scr) && scr.length && !scr.includes(this._c._screen)) return;
    if (Array.isArray(tvs) && tvs.length && !tvs.includes(tv.id)) return;
    this._rmAutoT = setTimeout(() => {
      const n2 = nowPlaying(this._hass, tv, this._c);
      if (n2?.live && `${tv.id}|${n2.title}` === key && this._rmTv()?.id === tv.id && !this._v.remote) this._openRemote();   // still that TV's page
    }, Math.max(0, Number(cfg(this._c, 'remote_auto_s')) || 0) * 1000);
  },
});

PlexCenterCard._test = { LAZY, lazyBg, lazyWatch, pageHidden, whenShown, FRESH, freshRun, freshRev, openDemoBuilder, rmaClean, markerSkip, rowShares, homeRows, rowFit, rowMaster, packRows, rmEntityCall, RM_SLOTS, lookDefault, SHOTS, appLogo, fieldLayout, fieldLines, rowVals, boxMask, fanShade, lookFor, LOOK_BASE, layoutItems, layoutKeyFor, flatPageStyle, presetLook, exportPageStyle, importPageStyle, pageLook, pageButtonsHtml, PAGE_PRESETS, PAGE_GROUPS, effectiveConfig, migratePhone, SCREENS, screenOf, secType, upcomingSensors, secStyle, plexAsUmc, headerLayout, DEFAULT_HEADER, normalizeConfig, cardVars, haCardStyle, homeOrder, homeSections, isRealPlayback, livePosition, fmtTime, nowPlaying, deepLinkKey, umcItems, umcLines,
  formatDate, colorMode, CARD_CSS, CACHE, VIEW };


// ---------------------------------------------------------------------------------------------------- calendar
/** Release types: label, icon, colour. */
const CAL_TYPES = { cinema: ['In cinemas', 'mdi:ticket-outline', '#ef4444'], digital: ['Digital', 'mdi:cloud-download-outline', '#a855f7'],
  physical: ['Blu-ray', 'mdi:disc', '#22c55e'], episode: ['Episodes', 'mdi:television-classic', '#38bdf8'] };
const CAL_STATUS = [['all', 'All', ''], ['monitored', 'Monitored', '#818cf8'], ['missing', 'Missing', '#f59e0b'], ['available', 'Available', '#22c55e']];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYmd = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
/** The local day of an entry (movie releases are dates; episodes are times). */
const evDay = (ev) => (ev.all_day ? String(ev.at).slice(0, 10) : ymd(new Date(ev.at)));
const nx = (ev) => (ev.season != null ? `${ev.season}x${String(ev.episode).padStart(2, '0')}` : '');
/** One day's entries with a show's episodes on that day grouped: [{ n: first index, idx: [all], count }]. */
function calGroups(idx, events) {
  const out = [], seen = new Map();
  for (const n of idx) {
    const ev = events[n];
    const k = ev.kind === 'episode' ? `tv:${ev.tvdb || ev.title}` : `n:${n}`;
    if (seen.has(k)) { const g = out[seen.get(k)]; g.idx.push(n); g.count++; continue; }
    seen.set(k, out.length); out.push({ n, idx: [n], count: 1 });
  }
  return out;
}
const sxe = (ev) => (ev.kind === 'episode' && ev.season != null ? `S${String(ev.season).padStart(2, '0')}E${String(ev.episode).padStart(2, '0')}` : '');

Object.assign(PlexCenterCard.prototype, {
  /** The Calendar page shows when it's on and Home Assistant has Sonarr or Radarr. */
  _calOn() { return !!cfg(this._c, 'calendar') && Object.values(this._conf?.arr || {}).some(Boolean); },

  /** The days the current view covers: [first day, number of days]. */
  _calRange() {
    const v = this._v, view = v.calView || cfg(this._c, 'calendar_view'), at = v.calDate ? parseYmd(v.calDate) : new Date();
    const ws = cfg(this._c, 'week_start') === 'sun' ? 0 : 1, back = (d) => (d.getDay() - ws + 7) % 7;
    if (view === 'day') return [new Date(at.getFullYear(), at.getMonth(), at.getDate()), 1, view];
    if (view === 'week') { const d = new Date(at.getFullYear(), at.getMonth(), at.getDate()); return [addDays(d, -back(d)), 7, view]; }
    const first = new Date(at.getFullYear(), at.getMonth(), 1);
    return [addDays(first, -back(first)), 42, 'month'];
  },

  async _renderCalendar(main) {
    if (this._phone) { await this._renderCalPhone(main); this._calWatch(main); return; }
    const done = this._renderCalendarTablet(main);
    this._calWatch(main);
    return done;
  },
  _calWatch(main) {
    if (!watchOn(this._c, 'cal') || main.querySelector('[data-sec="watching"]')) return;
    main.insertAdjacentHTML('afterbegin', '<div class="plc-sec plc-libwatch" data-sec="watching"></div>');
    this._paintWatching();
  },
  async _renderCalendarTablet(main) {
    const v = this._v, [start, days, view] = this._calRange(), at = v.calDate ? parseYmd(v.calDate) : new Date();
    const key = `cal:${ymd(start)}:${days}:${this._tv()?.id || ''}`;
    const title = view === 'month' ? at.toLocaleDateString([], { month: 'long', year: 'numeric' })
      : view === 'week' ? `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${addDays(start, 6).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`
        : at.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    const types = new Set(v.calTypes || []), status = v.calStatus || 'all';
    const pill = (attr, on, color, label) => `<button class="plc-cal-pill${on ? ' on' : ''}" ${attr}>${color ? `<span class="plc-cal-dot" style="background:${color}"></span>` : ''}${esc(label)}</button>`;
    main.innerHTML = `<div class="plc-cal" data-view="${view}">
      <div class="plc-cal-bar"><div class="plc-cal-title"><ha-icon icon="mdi:calendar-month"></ha-icon><span>${esc(title)}</span></div>
        <div class="plc-cal-nav"><div class="plc-cal-views">${['month', 'week', 'day'].map((x) => `<button class="${x === view ? 'on' : ''}" data-calview="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
          <button class="plc-chip" data-calnav="today">Today</button><button class="plc-icon-btn" data-calnav="-1" title="Back"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
          <button class="plc-icon-btn" data-calnav="1" title="Forward"><ha-icon icon="mdi:chevron-right"></ha-icon></button></div></div>
      <div class="plc-cal-filters"><span class="plc-cal-lbl">Show</span>${pill('data-caltype=""', !types.size, '', 'All')}${Object.entries(CAL_TYPES).map(([k, [n, , c]]) => pill(`data-caltype="${k}"`, types.has(k), c, n)).join('')}
        <span class="plc-cal-lbl">Status</span>${CAL_STATUS.map(([k, n, c]) => pill(`data-calstatus="${k}"`, status === k, c, n)).join('')}</div>
      <div class="plc-cal-note"></div><div class="plc-cal-body"><div class="plc-msg">Loading…</div></div></div>`;
    let res;
    try {
      const end = addDays(start, days);
      res = await cached(this._hass, key, 120000, () => ws(this._hass, 'calendar', { start: start.toISOString(), end: end.toISOString(), tv: this._tv()?.id }));
    } catch (e) { main.querySelector('.plc-cal-body').innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; return; }
    if (!main.isConnected || this._v.tab !== 'calendar') return;
    const bad = Object.entries(res.sources || {}).filter(([, st]) => st === 'error').map(([a]) => a[0].toUpperCase() + a.slice(1));
    main.querySelector('.plc-cal-note').innerHTML = bad.length ? `<div class="plc-note err"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span>${esc(bad.join(' and '))} couldn't be reached: its entries are missing.</span></div>` : '';
    const today = ymd(new Date());
    const keep = (ev) => (!types.size || types.has(ev.release)) && (status === 'all' || (status === 'monitored' && ev.monitored)
      || (status === 'available' && ev.has_file) || (status === 'missing' && !ev.has_file && ev.monitored && evDay(ev) <= today));
    const evs = (res.events || []).filter(keep);
    this._calEvents = evs;
    const byDay = new Map();
    evs.forEach((ev, i) => { const d = evDay(ev); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); });
    const body = main.querySelector('.plc-cal-body');
    body.innerHTML = view === 'month' ? this._calMonth(start, at, byDay, today) : view === 'week' ? this._calWeek(start, byDay, today) : this._calDay(ymd(start), byDay);
  },

  /** Phones (like nzb360): a compact month with dots, and the chosen day's entries as cards below. */
  async _renderCalPhone(main) {
    const v = this._v, at = v.calDate ? parseYmd(v.calDate) : new Date();
    const first = new Date(at.getFullYear(), at.getMonth(), 1), [start, days, view] = this._calRange(), today = ymd(new Date());
    const title = view === 'month' ? at.toLocaleDateString([], { month: 'long', year: 'numeric' })
      : view === 'week' ? `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${addDays(start, 6).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
        : at.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const step = { month: ['Last month', 'Next month'], week: ['Last week', 'Next week'], day: ['Previous day', 'Next day'] }[view];
    const types = new Set(v.calTypes || []), status = v.calStatus || 'all';
    const pill = (attr, on, color, label) => `<button class="plc-cal-pill${on ? ' on' : ''}" ${attr}>${color ? `<span class="plc-cal-dot" style="background:${color}"></span>` : ''}${esc(label)}</button>`;
    main.innerHTML = `<div class="plc-cal plc-calp"><div class="plc-calp-head"><ha-icon icon="mdi:calendar-month"></ha-icon>
        <div class="plc-calp-ttl"><span>Calendar</span><b>${esc(title)}</b></div>
        <span class="plc-calp-legend">${Object.values(CAL_TYPES).map(([, , c]) => `<i style="background:${c}"></i>`).join('')}</span><span class="plc-sp"></span>
        <button class="plc-icon-btn" data-calfilt title="Filters"><ha-icon icon="mdi:filter-variant"></ha-icon></button>
        <button class="plc-icon-btn" data-calnav="-1" title="${step[0]}"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
        <button class="plc-icon-btn" data-calnav="1" title="${step[1]}"><ha-icon icon="mdi:chevron-right"></ha-icon></button></div>
      <div class="plc-calp-views"><div class="plc-cal-views">${['month', 'week', 'day'].map((x) => `<button class="${x === view ? 'on' : ''}" data-calview="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
        <span class="plc-sp"></span><button class="plc-chip" data-calnav="today">Today</button></div>
      ${v.calFilt ? `<div class="plc-cal-filters">${pill('data-caltype=""', !types.size, '', 'All')}${Object.entries(CAL_TYPES).map(([k, [n, , c]]) => pill(`data-caltype="${k}"`, types.has(k), c, n)).join('')}
        ${CAL_STATUS.map(([k, n, c]) => pill(`data-calstatus="${k}"`, status === k, c, n)).join('')}</div>` : ''}
      <div class="plc-cal-note"></div><div class="plc-calp-body"><div class="plc-msg">Loading…</div></div></div>`;
    let res;
    try { res = await cached(this._hass, `cal:${ymd(start)}:${days}:${this._tv()?.id || ''}`, 120000, () => ws(this._hass, 'calendar', { start: start.toISOString(), end: addDays(start, days).toISOString(), tv: this._tv()?.id })); }
    catch (e) { main.querySelector('.plc-calp-body').innerHTML = `<div class="plc-msg err">${esc(e?.message || e)}</div>`; return; }
    if (!main.isConnected || this._v.tab !== 'calendar') return;
    const bad = Object.entries(res.sources || {}).filter(([, st]) => st === 'error').map(([a]) => a[0].toUpperCase() + a.slice(1));
    main.querySelector('.plc-cal-note').innerHTML = bad.length ? `<div class="plc-note err"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span>${esc(bad.join(' and '))} couldn't be reached.</span></div>` : '';
    const keep = (ev) => (!types.size || types.has(ev.release)) && (status === 'all' || (status === 'monitored' && ev.monitored)
      || (status === 'available' && ev.has_file) || (status === 'missing' && !ev.has_file && ev.monitored && evDay(ev) <= today));
    this._calEvents = (res.events || []).filter(keep);
    const byDay = new Map();
    this._calEvents.forEach((ev, i) => { const d = evDay(ev); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(i); });
    this._calPhoneByDay = byDay;
    if (view !== 'month') { this._paintCalPhoneDays(main, view, at, today); return; }
    if (!v.calSel || parseYmd(v.calSel).getMonth() !== at.getMonth()) v.calSel = at.getMonth() === new Date().getMonth() && at.getFullYear() === new Date().getFullYear() ? today : ymd(first);
    this._paintCalPhone(main, start, at, today);
  },
  /** Phone Week / Day: a strip of the week's days (tap one for its Day), then the entries (Week: every day, Day: that day). */
  _paintCalPhoneDays(main, view, at, today) {
    const byDay = this._calPhoneByDay, ws2 = cfg(this._c, 'week_start') === 'sun' ? 0 : 1;
    const d0 = new Date(at.getFullYear(), at.getMonth(), at.getDate()), wk = addDays(d0, -((d0.getDay() - ws2 + 7) % 7)), sel = view === 'day' ? ymd(d0) : '';
    const strip = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(wk, i), k = ymd(d), list = (byDay.get(k) || []).map((n) => this._calEvents[n]);
      return `<button class="plc-calp-cell${k === today ? ' today' : ''}${k === sel ? ' sel' : ''}" data-calday="${k}"><span class="plc-calp-wd">${esc(d.toLocaleDateString([], { weekday: 'short' }))}</span>
        <span class="plc-calp-num">${d.getDate()}</span><span class="plc-calp-dots">${list.slice(0, 3).map((ev) => `<i style="background:${this._calColor(ev)}"></i>`).join('')}</span></button>`;
    }).join('');
    const dayList = (k) => calGroups(byDay.get(k) || [], this._calEvents).map((g) => this._calItem(g.n, { phone: true, group: g })).join('');
    let list;
    if (view === 'day') list = dayList(sel) || `<div class="plc-msg">Nothing on ${esc(d0.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}.</div>`;
    else {
      list = Array.from({ length: 7 }, (_, i) => {
        const d = addDays(wk, i), k = ymd(d), cards = dayList(k);
        return cards ? `<button class="plc-calp-dayh${k === today ? ' today' : ''}" data-calday="${k}">${esc(d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }))}${k === today ? ' · Today' : ''}</button>${cards}` : '';
      }).join('') || '<div class="plc-msg">Nothing this week.</div>';
    }
    main.querySelector('.plc-calp-body').innerHTML = `<div class="plc-calp-grid plc-calp-strip">${strip}</div><div class="plc-calp-sep"></div><div class="plc-calp-list">${list}</div>`;
  },
  _paintCalPhone(main, start, at, today) {
    const byDay = this._calPhoneByDay, sel = this._v.calSel, month = at.getMonth();
    const dows = Array.from({ length: 7 }, (_, i) => addDays(start, i).toLocaleDateString([], { weekday: 'short' }));
    const cells = Array.from({ length: 42 }, (_, i) => {
      const d = addDays(start, i), k = ymd(d), list = (byDay.get(k) || []).map((n) => this._calEvents[n]);
      const label = list.find((ev) => ev.premiere) ? (list.find((ev) => ev.premiere === 'series') ? 'Premiere' : 'New season') : list.find((ev) => ev.finale) ? 'Finale' : '';
      const labelEv = list.find((ev) => ev.premiere || ev.finale);
      const dots = list.slice(0, 3).map((ev) => `<i style="background:${this._calColor(ev)}"></i>`).join('');
      return `<button class="plc-calp-cell${d.getMonth() !== month ? ' out' : ''}${k === today ? ' today' : ''}${k === sel ? ' sel' : ''}" data-calsel="${k}">
        <span class="plc-calp-num">${d.getDate()}</span>${label ? `<span class="plc-calp-lbl" style="color:${this._calColor(labelEv)}">${esc(label)}</span>` : ''}<span class="plc-calp-dots">${dots}</span></button>`;
    }).join('');
    const groups = calGroups(byDay.get(sel) || [], this._calEvents);
    const cards = groups.map((g) => this._calItem(g.n, { phone: true, group: g })).join('');
    main.querySelector('.plc-calp-body').innerHTML = `<div class="plc-calp-grid">${dows.map((n) => `<div class="plc-cal-dow">${esc(n)}</div>`).join('')}${cells}</div>
      <div class="plc-calp-sep"></div><div class="plc-calp-list">${cards || `<div class="plc-msg">Nothing on ${esc(parseYmd(sel).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}.</div>`}</div>`;
  },

  _calTime(ev) { return ev.all_day ? '' : new Date(ev.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: cfg(this._c, 'clock') !== '24' }); },
  _calColor(ev) { return (CAL_TYPES[ev.release] || CAL_TYPES.episode)[2]; },
  _calBadge(ev) { return ev.premiere === 'series' ? 'Premiere' : ev.premiere === 'season' ? 'New season' : ev.finale ? 'Finale' : ''; },

  _calMonth(start, at, byDay, today) {
    const max = Math.max(1, Number(cfg(this._c, 'calendar_max')) || 4), month = at.getMonth();
    const dows = Array.from({ length: 7 }, (_, i) => addDays(start, i).toLocaleDateString([], { weekday: 'short' }));
    const cells = Array.from({ length: 42 }, (_, i) => {
      const d = addDays(start, i), k = ymd(d), list = byDay.get(k) || [];
      const blocks = list.slice(0, max).map((n) => {
        const ev = this._calEvents[n], badge = this._calBadge(ev);
        return `<button class="plc-cal-block${ev.has_file ? ' has' : ''}" style="--c:${this._calColor(ev)}" data-calev="${n}" title="${esc(`${ev.title} ${sxe(ev)}`)}">${badge ? `<b>${esc(badge)}</b> ` : ''}${esc(ev.title)}${sxe(ev) ? ` <span>${sxe(ev)}</span>` : ''}</button>`;
      }).join('');
      return `<div class="plc-cal-cell${d.getMonth() !== month ? ' out' : ''}${k === today ? ' today' : ''}"><button class="plc-cal-num" data-calday="${k}">${d.getDate()}</button>
        <div class="plc-cal-evs">${blocks}${list.length > max ? `<button class="plc-cal-more" data-calday="${k}">+${list.length - max} more</button>` : ''}</div></div>`;
    }).join('');
    return `<div class="plc-cal-grid">${dows.map((n) => `<div class="plc-cal-dow">${esc(n)}</div>`).join('')}${cells}</div>`;
  },

  /** A calendar item in the look of this screen: poster / fanart / fanart-fade, the lines, corner icons, status. */
  _calItem(n, { big = false, phone = false, group = null } = {}) {
    const ev = this._calEvents[n], l = lookFor(this._c, 'calendar', this._c._screen || 'tablet_landscape');
    const c = this._calColor(ev), badge = this._calBadge(ev), [label, icon] = CAL_TYPES[ev.release] || CAL_TYPES.episode;
    const last = group && group.count > 1 ? this._calEvents[group.idx[group.idx.length - 1]] : null;
    const time = this._calTime(ev);
    const day = (ev.all_day ? parseYmd(ev.at) : new Date(ev.at)).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const info = ev.kind === 'episode' ? (last ? `${nx(ev)} – ${nx(last)}` : [phone ? nx(ev) : sxe(ev), ev.episode_title].filter(Boolean).join(phone ? ' • ' : ' · ')) : label;
    const own = (this._c.looks || {})[`calendar:${this._c._screen || 'tablet_landscape'}`] || {};
    const vals = { title: `${ev.title}${phone && ev.year && ev.kind === 'episode' ? ` (${ev.year})` : ''}`, badge,
      episode: ev.kind === 'episode' ? (last ? `${nx(ev)} – ${nx(last)}` : (phone ? nx(ev) : sxe(ev))) : '',
      eptitle: ev.kind === 'episode' && !last ? ev.episode_title : '', release: ev.kind === 'movie' ? label : '',
      date: day, time: l.time_corner ? '' : time, network: ev.network || ev.studio, runtime: ev.runtime ? `${ev.runtime} min` : '' };
    void info;
    const text = fieldLines('calendar', own, vals).map(([n2, h]) => `<span class="plc-ci-${LINE_IDS[n2 - 1]}">${h}</span>`).join('')
      + (big && ev.overview ? `<span class="plc-lrow-sum">${esc(ev.overview)}</span>` : '');
    const corner = `${l.time_corner && time ? `<span class="plc-ci-time">${esc(time)}</span>` : ''}${l.type_icon ? `<ha-icon class="plc-ci-type" icon="mdi:${ev.kind === 'movie' ? 'movie-open' : 'television-classic'}"></ha-icon>` : ''}`;
    const marks = `${l.status && ev.watched ? '<ha-icon class="plc-ci-watched" icon="mdi:check-circle" title="Watched"></ha-icon>' : ''}${l.status && ev.has_file && !ev.watched ? '<span class="plc-ci-avail" title="Available"></span>' : ''}`;
    const img = l.image === 'poster'
      ? `<span class="plc-ci-poster"${lazyBg(ev.poster)}>${ev.poster ? '' : `<ha-icon icon="${icon}"></ha-icon>`}${corner}</span>`
      : `<span class="plc-ci-fan"${lazyBg(ev.fanart || ev.poster)}></span>`;
    return `<button class="plc-ci img-${l.image}${l.border ? ' bordered' : ''} tbg-${l.text_bg}${big ? ' big' : ''}${phone ? ' phone' : ''}" style="--c:${c};--li-fanbg-a:${Number(l.text_bg_opacity) / 100};--li-fanbg:${fanShade(l)};--li-fanbg-blur:${Number(l.text_bg_blur)}px;--li-fade-w:${Number(l.fade_width)}%;--li-fade-d:${Number(l.fade_dist)}%;--li-fade-s:${Number(l.fade_start)}%;--li-boxmask:${boxMask(l)};${lookVars(l)}" data-calev="${n}">
      ${img}<span class="plc-ci-txt">${text}</span>${l.image === 'poster' ? '' : `<span class="plc-ci-corner">${corner}</span>`}
      ${group && group.count > 1 ? `<span class="plc-calp-ring">${group.count}</span>` : ''}${marks}</button>`;
  },

  _calCard(n, big = false) { return this._calItem(n, { big }); },

  _calWeek(start, byDay, today) {
    return `<div class="plc-cal-week">${Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i), k = ymd(d), list = byDay.get(k) || [];
      return `<div class="plc-cal-wcol${k === today ? ' today' : ''}"><button class="plc-cal-whead" data-calday="${k}"><span>${esc(d.toLocaleDateString([], { weekday: 'short' }))}</span><b>${d.getDate()}</b></button>
        ${list.map((n) => this._calCard(n)).join('') || '<div class="plc-cal-empty">—</div>'}</div>`;
    }).join('')}</div>`;
  },

  _calDay(k, byDay) {
    const list = byDay.get(k) || [];
    return list.length ? `<div class="plc-cal-daylist">${list.map((n) => this._calCard(n, true)).join('')}</div>` : '<div class="plc-msg">Nothing on this day.</div>';
  },

  /** Quick look: fanart, poster, what and when, status, overview, Trailer, and Play / Open when it is in Plex. */
  /** A Sonarr / Radarr entry as the info card wants it (Calendar quick look and Coming Soon details). */
  _calInfo(ev) {
    const [label, icon] = CAL_TYPES[ev.release] || CAL_TYPES.episode, c = this._calColor(ev), badge = this._calBadge(ev);
    const when = `${(ev.all_day ? parseYmd(ev.at) : new Date(ev.at)).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}${this._calTime(ev) ? ` · ${this._calTime(ev)}` : ''}`;
    const status = [ev.watched && ['Watched', '#22c55e'], ev.has_file ? ['Available', '#22c55e'] : ev.monitored ? (evDay(ev) <= ymd(new Date()) ? ['Missing', '#f59e0b'] : ['Monitored', '#818cf8']) : ['Not monitored', '#9ca3af'],
      badge && [badge, c]].filter(Boolean).map(([t, col]) => `<span class="plc-cal-chip" style="--c:${col}">${esc(t)}</span>`).join('');
    const ep = ev.kind === 'episode';
    return { eyebrow: [ep ? when : `${label} · ${when}`, null, c], title: ev.title, status, icon,
      sub: ep ? ev.episode_title || '' : '', se: ep ? (ev.season != null && ev.episode != null ? `S${ev.season} · E${ev.episode}` : sxe(ev)) : '', runtime: ev.runtime ? fmtRun(ev.runtime * 60) : '',
      meta: [ev.year, ev.network || ev.studio, ev.certification, (ev.genres || []).join(', ')].filter(Boolean).join(' · ') };
  },
  async _calQuick(n) {
    const ev = this._calEvents?.[n];
    if (!ev) return;
    const ci = this._calInfo(ev), meta = ci.meta;
    this._sheet(this._infoHtml({ cls: 'plc-cq', art: ev.fanart || ev.poster, poster: ev.poster, close: 'data-close-sheet',
      eyebrow: ci.eyebrow, title: ci.title, sub: ci.sub, se: ci.se, runtime: ci.runtime, status: ci.status,
      body: `${meta ? `<div class="plc-meta">${esc(meta)}</div>` : ''}${ev.overview ? `<div>${esc(ev.overview)}</div>` : ''}
        <div class="plc-btns"><span data-calplex></span><button class="plc-btn" data-caltrailer><ha-icon icon="mdi:movie-open-play"></ha-icon>Trailer</button>
          <button class="plc-btn" data-close-sheet>Close</button></div>` }), null, false);
    this._calQuickEv = ev;
    if (ev.plex_key || ev.plex_show) {   // known in Plex from the calendar's marks
      this._calHit = ev.plex_key && ev.kind === 'movie' ? { key: ev.plex_key, type: 'movie', title: ev.title }
        : { key: ev.plex_show || ev.plex_key, type: 'show', title: ev.title };
      if (ev.kind === 'episode' && ev.plex_show) this._root.querySelector('.plc-cq [data-caltrailer]')?.insertAdjacentHTML('beforebegin', this._openShowHtml({ type: 'episode', show_key: ev.plex_show, show: ev.title }));
      const slot = this._root.querySelector('.plc-cq [data-calplex]'), tgt = this._target();
      this._root.querySelector('.plc-cq .plc-btns')?.insertAdjacentHTML('beforebegin', `<div class="plc-meta plc-target">Play on ${this._pickChip()}</div>`);
      if (slot) slot.outerHTML = `<button class="plc-btn main" data-calplay><ha-icon icon="mdi:${tgt === 'local' ? 'open-in-new' : 'play'}"></ha-icon>${tgt === 'local' ? 'Open on this device'
        : `${this._calHit.type === 'show' ? 'Play next episode' : 'Play'} on ${esc(tvLabel(tgt))}`}</button>`;
      return;
    }
    try {   // is it in Plex? (same title, the right type, the year for movies)
      const res = await ws(this._hass, 'search', { tv: this._tv()?.id, query: ev.title, limit: 10 });
      const want = ev.kind === 'movie' ? 'movie' : 'show', low = (x) => String(x || '').toLowerCase();
      const hit = (res || []).flatMap((g) => g.items || []).find((it) => it.type === want && low(it.title) === low(ev.title) && (want !== 'movie' || !ev.year || !it.year || Math.abs(it.year - ev.year) <= 1));
      const slot = this._root.querySelector('.plc-cq [data-calplex]');
      if (!hit || !slot) return;
      this._calHit = hit;
      if (hit.type === 'show') this._root.querySelector('.plc-cq [data-caltrailer]')?.insertAdjacentHTML('beforebegin', this._openShowHtml({ type: 'episode', show_key: hit.key, show: hit.title }));
      const tgt = this._target();
      this._root.querySelector('.plc-cq .plc-btns')?.insertAdjacentHTML('beforebegin', `<div class="plc-meta plc-target">Play on ${this._pickChip()}</div>`);
      slot.outerHTML = `<button class="plc-btn main" data-calplay><ha-icon icon="mdi:${tgt === 'local' ? 'open-in-new' : 'play'}"></ha-icon>${tgt === 'local' ? 'Open on this device'
        : `${hit.type === 'show' ? 'Play next episode' : 'Play'} on ${esc(tvLabel(tgt))}`}</button>`;
    } catch { /* not found: Trailer only */ }
  },

  _calClick(t) {
    let el;
    const v = this._v, rerender = () => this._renderCalendar(this._root.querySelector('.plc-main'));
    if ((el = t('[data-calsel]'))) {
      v.calSel = el.dataset.calsel;
      const main = this._root.querySelector('.plc-main'), at = v.calDate ? parseYmd(v.calDate) : new Date();
      const ws2 = cfg(this._c, 'week_start') === 'sun' ? 0 : 1, first = new Date(at.getFullYear(), at.getMonth(), 1);
      this._paintCalPhone(main, addDays(first, -((first.getDay() - ws2 + 7) % 7)), at, ymd(new Date()));
      return true;
    }
    if (t('[data-calfilt]')) { v.calFilt = !v.calFilt; rerender(); return true; }
    if ((el = t('[data-calview]'))) { v.calView = el.dataset.calview; rerender(); return true; }
    if ((el = t('[data-calnav]'))) {
      const dir = el.dataset.calnav, view = v.calView || cfg(this._c, 'calendar_view'), at = v.calDate ? parseYmd(v.calDate) : new Date();
      if (dir === 'today') v.calDate = null;
      else if (view === 'month') v.calDate = ymd(new Date(at.getFullYear(), at.getMonth() + Number(dir), 1));
      else v.calDate = ymd(addDays(at, Number(dir) * (view === 'week' ? 7 : 1)));
      rerender(); return true;
    }
    if ((el = t('[data-caltype]'))) {
      const k = el.dataset.caltype, s2 = new Set(v.calTypes || []);
      if (!k) s2.clear(); else if (s2.has(k)) s2.delete(k); else s2.add(k);
      v.calTypes = [...s2]; rerender(); return true;
    }
    if ((el = t('[data-calstatus]'))) { v.calStatus = el.dataset.calstatus; rerender(); return true; }
    if ((el = t('[data-calday]'))) { v.calView = 'day'; v.calDate = el.dataset.calday; rerender(); return true; }
    if ((el = t('[data-calev]'))) { this._calQuick(Number(el.dataset.calev)); return true; }
    if (t('[data-caltrailer]')) {
      const ev = this._calQuickEv;
      if (ev) this._playTrailer({ title: ev.title, year: ev.year, trailer: ev.trailer ? `https://www.youtube.com/watch?v=${ev.trailer}` : null });
      return true;
    }
    if (t('[data-calplay]')) { const it = this._calHit; this._closeSheet(true); if (it) this._play(it, it.type === 'show' ? 'next' : 'play'); return true; }
    return false;
  },
});

// ---------------------------------------------------------------- Demo builder (a full page; from the remote or the editor)
/* A native <dialog> opened with showModal(): it sits on top of everything, Home Assistant's own dialogs included, so it
 * also works from the card editor. It lives in document.body, styled by HA's theme. */
const DMB_CSS = `
dialog.plc-dmb { position: fixed; inset: 0; width: 100vw; height: 100vh; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 0; border: none;
  background: var(--primary-background-color, #111); color: var(--primary-text-color, #e8e8e8); font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif)); font-size: 14px; z-index: 1000; }
dialog.plc-dmb[open] { display: flex; flex-direction: column; }
dialog.plc-dmb::backdrop { background: rgba(0,0,0,.6); }
.plc-dmb *, .plc-dmb *::before, .plc-dmb *::after { box-sizing: border-box; }
.plc-dmb.busy .dmb-body { opacity: .6; pointer-events: none; }
.plc-dmb .dmb-top { display: flex; align-items: center; gap: 16px; padding: 14px 24px; border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.25)); }
.plc-dmb h2 { margin: 0; font-size: 22px; font-weight: 600; } .plc-dmb h3 { margin: 0; font-size: 17px; font-weight: 600; } .plc-dmb h4 { margin: 0; font-size: 16px; font-weight: 600; }
.plc-dmb .dmb-top small, .plc-dmb .sub { opacity: .7; }
.plc-dmb .sp { flex: 1; }
.plc-dmb .msg { font-size: 13.5px; } .plc-dmb .msg.bad { color: var(--error-color, #db4437); }
.plc-dmb .dmb-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 20px; padding: 20px 24px; }
.plc-dmb .pane { min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 16px; border-radius: 16px; background: var(--card-background-color, #1c1c1c); border: 1px solid var(--divider-color, rgba(127,127,127,.25)); }
.plc-dmb .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.plc-dmb .list { flex: 1 1 auto; min-height: 120px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; padding-right: 4px; }
.plc-dmb .row { display: flex; align-items: center; gap: 12px; padding: 6px 8px; border-radius: 12px; border: 1px solid transparent; }
.plc-dmb .row:hover { background: rgba(127,127,127,.08); }
.plc-dmb .row.on { border-color: var(--primary-color, #03a9f4); background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent); }
.plc-dmb .row[hidden] { display: none; }
.plc-dmb .pick { display: grid; place-items: center; width: 34px; height: 34px; flex: none; cursor: pointer; }
.plc-dmb .pick input { width: 22px; height: 22px; margin: 0; accent-color: var(--primary-color, #03a9f4); cursor: pointer; }
.plc-dmb .th { width: 128px; height: 72px; flex: none; border-radius: 8px; background: center / cover no-repeat rgba(127,127,127,.15); }
.plc-dmb .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.plc-dmb .t b { font-weight: 600; font-size: 15px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.plc-dmb .t .in { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.plc-dmb .cchip { height: 22px; padding: 0 9px; border-radius: 999px; border: 1px solid var(--divider-color, rgba(127,127,127,.4)); background: rgba(127,127,127,.12);
  color: inherit; font-size: 11.5px; line-height: 20px; white-space: nowrap; max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
.plc-dmb .cchip.on { border-color: var(--primary-color, #03a9f4); background: color-mix(in srgb, var(--primary-color, #03a9f4) 22%, transparent); font-weight: 600; }
.plc-dmb .t small { opacity: .65; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.plc-dmb .n { width: 26px; flex: none; text-align: center; opacity: .6; }
.plc-dmb button { font: inherit; cursor: pointer; }
.plc-dmb .btn { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, rgba(127,127,127,.35)); background: none; color: inherit; white-space: nowrap; }
.plc-dmb .btn ha-icon { --mdc-icon-size: 20px; }
.plc-dmb .btn.go { background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); border-color: transparent; font-weight: 600; }
.plc-dmb .btn.bad { color: var(--error-color, #db4437); }
.plc-dmb .btn.on { border-color: var(--primary-color, #03a9f4); background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent); font-weight: 600; }
.plc-dmb .btn .c { opacity: .6; font-weight: 400; }
.plc-dmb .btn:disabled, .plc-dmb .ib:disabled { opacity: .35; cursor: default; }
.plc-dmb .ib { width: 38px; height: 38px; flex: none; border-radius: 50%; border: 1px solid var(--divider-color, rgba(127,127,127,.35)); background: none; color: inherit; display: grid; place-items: center; }
.plc-dmb .ib.bad { color: var(--error-color, #db4437); }
.plc-dmb input[type=text], .plc-dmb input[type=search] { height: 38px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--divider-color, rgba(127,127,127,.35));
  background: var(--input-fill-color, rgba(127,127,127,.08)); color: inherit; font: inherit; min-width: 0; }
.plc-dmb input.grow { flex: 1 1 200px; }
.plc-dmb textarea.desc { width: 100%; min-height: 56px; resize: vertical; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--divider-color, rgba(127,127,127,.35));
  background: var(--input-fill-color, rgba(127,127,127,.08)); color: inherit; font: inherit; line-height: 1.4; }
.plc-dmb .hint { margin: 0; opacity: .7; font-size: 13.5px; line-height: 1.4; }
.plc-dmb .box { padding: 12px; border-radius: 12px; background: rgba(127,127,127,.08); display: flex; flex-direction: column; gap: 10px; }
@media (max-width: 900px) {
  .plc-dmb .dmb-body { grid-template-columns: minmax(0, 1fr); overflow-y: auto; padding: 12px; gap: 12px; }
  .plc-dmb .pane { min-width: 0; padding: 12px; } .plc-dmb .row { gap: 8px; padding: 4px; }
  .plc-dmb .btn { white-space: normal; height: auto; min-height: 38px; padding: 6px 12px; text-align: left; }
  .plc-dmb input[type=search] { flex: 1 1 100%; } .plc-dmb .ib { width: 34px; height: 34px; }
  .plc-dmb .pane { min-height: 70vh; } .plc-dmb .dmb-top { padding: 10px 12px; } .plc-dmb .th { width: 88px; height: 50px; }
}`;

/** Open the Demo builder for a TV's demo library. `done` runs when it closes (to refresh what opened it). */
function openDemoBuilder(hass, tv, done) {
  if (!hass || !tv) return null;
  if (!document.getElementById('plc-dmb-css')) {
    const st = document.createElement('style'); st.id = 'plc-dmb-css'; st.textContent = DMB_CSS; document.head.appendChild(st);
  }
  document.querySelectorAll('dialog.plc-dmb').forEach((d) => d.remove());
  const b = new DemoBuilder(hass, tv, done);
  b.open();
  return b;
}

class DemoBuilder {
  constructor(hass, tv, done) {
    Object.assign(this, { hass, tv, done, info: null, clips: {}, pick: new Set(), col: null, filter: '', edit: null, renaming: false, confirmDel: false, busy: false, msg: '', bad: false });
  }
  open() {
    const d = this.el = document.createElement('dialog');
    d.className = 'plc-dmb';
    d.addEventListener('click', (e) => this._click(e));
    d.addEventListener('input', (e) => this._input(e));
    d.addEventListener('change', (e) => {
      if (e.target.dataset.pick) this._tick(e.target.dataset.pick, e.target.checked);
      else if (e.target.hasAttribute('data-desc') && this.col) this._op('describe', { collection: this.col, summary: e.target.value }, 'Description saved.');
    });
    d.addEventListener('keydown', (e) => this._key(e));
    d.addEventListener('close', () => this._closed());
    document.body.appendChild(d);
    if (typeof d.showModal === 'function') { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } } else d.setAttribute('open', '');
    this.paint();
    this.load();
  }
  close() { if (typeof this.el.close === 'function' && this.el.open) this.el.close(); else this._closed(); }
  _closed() { if (this._gone) return; this._gone = true; this.el.remove(); this.done?.(); }
  _say(msg, bad = false) { this.msg = msg; this.bad = bad; }
  async _ws(name, data) { return ws(this.hass, name, { tv: this.tv.id, ...data }); }
  async load() {
    try {
      this.info = await this._ws('demos', {});
      const cols = (this.info.sequences || []).filter((x) => x.id !== 'all');
      if (this.col && !cols.some((c) => c.id === this.col)) this.col = null;
      if (!this.col && cols.length) this.col = cols[0].id;
      this.clips.all = await this._ws('demos/clips', { sequence: 'all' });
      // every collection's clips: which collections each clip is in (chips on its row)
      const got = await Promise.all(cols.map((c) => this._ws('demos/clips', { sequence: c.id }).catch(() => null)));
      this.clips = { all: this.clips.all };
      cols.forEach((c, k) => { if (got[k]) this.clips[c.id] = got[k]; });
    } catch (e) { this._say(String(e?.message || e), true); }
    this.paint();
  }
  async _op(op, data, ok, onOk) {
    this.busy = true; this.paint();
    try {
      const r = await this._ws('demos/collection', { op, ...data });
      if (op === 'create' && r?.id) this.col = String(r.id);
      if (op === 'delete') this.col = null;
      onOk?.();
      this._say(ok || '');
    } catch (e) { this._say(`Plex: ${e?.message || e}`, true); }
    this.busy = false;
    await this.load();
  }
  _tick(key, on) { if (on) this.pick.add(key); else this.pick.delete(key); this.paint(); }
  _input(e) {
    const el = e.target;
    if (el.hasAttribute('data-find')) {
      this.filter = el.value.trim().toLowerCase();
      this.el.querySelectorAll('[data-hay]').forEach((r) => { r.hidden = !!this.filter && !r.dataset.hay.includes(this.filter); });
    }
  }
  _key(e) {
    const el = e.target;
    if (e.key === 'Escape' && (el.dataset.labin !== undefined || el.dataset.renin !== undefined)) { e.preventDefault(); this.edit = null; this.renaming = false; this.paint(); return; }
    if (e.key !== 'Enter') return;
    if (el.dataset.labin !== undefined) { e.preventDefault(); this._saveLabel(el.dataset.labin, el.value); }
    else if (el.dataset.renin !== undefined) { e.preventDefault(); this._rename(el.value); }
    else if (el.hasAttribute('data-newname')) { e.preventDefault(); this._create(); }
  }
  async _saveLabel(key, value) {
    try { await ws(this.hass, 'demos/label', { key, label: value.trim() }); this._say('Label saved.'); } catch (e) { this._say(String(e?.message || e), true); }
    this.edit = null;
    await this.load();
  }
  _rename(v) { const name = v.trim(); this.renaming = false; if (name) this._op('rename', { collection: this.col, title: name }, 'Renamed.'); else this.paint(); }
  _create() {
    const inp = this.el.querySelector('[data-newname]'), name = inp?.value.trim(), keys = [...this.pick], summary = this.el.querySelector('[data-newdesc]')?.value.trim() || '';
    if (!keys.length) { this._say('Tick some clips first.', true); this.paint(); return; }
    if (!name) { this._say('Give the new collection a name.', true); this.paint(); inp?.focus(); return; }
    this._op('create', { title: name, keys, ...(summary ? { summary } : {}) }, `Made "${name}".`, () => {
      this.pick = new Set();
      for (const sel of ['[data-newname]', '[data-newdesc]']) { const n = this.el.querySelector(sel); if (n) n.value = ''; }
    });
  }
  _click(e) {
    const t = (sel) => e.target.closest?.(sel);
    let el;
    if (t('[data-close]')) { this.close(); return; }
    if ((el = t('[data-col]'))) { this.col = el.dataset.col; this.renaming = false; this.confirmDel = false; if (!this.clips[this.col]) this._ws('demos/clips', { sequence: this.col }).then((r) => { this.clips[this.col] = r; this.paint(); }).catch(() => {}); this.paint(); return; }
    if (t('[data-create]')) { this._create(); return; }
    if (t('[data-add]')) { const keys = [...this.pick]; this._op('add', { collection: this.col, keys }, `Added ${keys.length}.`, () => { this.pick = new Set(); }); return; }
    if (t('[data-tickall]')) { this.el.querySelectorAll('[data-hay]').forEach((r) => { if (!r.hidden) this.pick.add(r.dataset.row); }); this.paint(); return; }
    if (t('[data-clear]')) { this.pick = new Set(); this.paint(); return; }
    if ((el = t('[data-lab]'))) { this.edit = el.dataset.lab; this.paint(); const i = this.el.querySelector('[data-labin]'); i?.focus(); i?.select(); return; }
    if ((el = t('[data-labsave]'))) { const i = this.el.querySelector('[data-labin]'); if (i) this._saveLabel(el.dataset.labsave, i.value); return; }
    if (t('[data-labx]')) { this.edit = null; this.paint(); return; }
    if (t('[data-ren]')) { this.renaming = true; this.paint(); const i = this.el.querySelector('[data-renin]'); i?.focus(); i?.select(); return; }
    if (t('[data-rensave]')) { this._rename(this.el.querySelector('[data-renin]')?.value || ''); return; }
    if (t('[data-renx]')) { this.renaming = false; this.paint(); return; }
    if (t('[data-del]')) { this.confirmDel = true; this.paint(); return; }
    if (t('[data-delno]')) { this.confirmDel = false; this.paint(); return; }
    if (t('[data-delyes]')) { this.confirmDel = false; this._op('delete', { collection: this.col }, 'Collection deleted. The clips are still in the library.'); return; }
    if ((el = t('[data-move]'))) {
      const [key, dir] = el.dataset.move.split('|'), cl = this.clips[this.col] || [], i = cl.findIndex((c) => c.key === key);
      if (i < 0) return;
      const after = dir === 'up' ? (i >= 2 ? cl[i - 2].key : null) : dir === 'down' ? cl[i + 1]?.key : dir === 'top' ? null : cl[cl.length - 1]?.key;
      if (after === key) return;
      this._op('move', { collection: this.col, key, after });
      return;
    }
    if ((el = t('[data-rm]'))) { this._op('remove', { collection: this.col, keys: [el.dataset.rm] }); }
  }
  paint() {
    const d = this.el;
    if (!d || this._gone) return;
    const scroll = [...d.querySelectorAll('[data-scroll]')].map((x) => [x.dataset.scroll, x.scrollTop]);
    const f = d.querySelector('[data-find]'), hadFocus = f && document.activeElement === f, newName = d.querySelector('[data-newname]')?.value;
    const newDesc = d.querySelector('[data-newdesc]')?.value, descBox = d.querySelector('[data-desc]'), descNow = descBox && document.activeElement === descBox ? descBox.value : null;
    d.classList.toggle('busy', this.busy);
    d.innerHTML = this._html();
    scroll.forEach(([k, top]) => { const x = d.querySelector(`[data-scroll="${k}"]`); if (x) x.scrollTop = top; });
    if (newName) { const n = d.querySelector('[data-newname]'); if (n) n.value = newName; }
    if (newDesc) { const n = d.querySelector('[data-newdesc]'); if (n) n.value = newDesc; }
    if (descNow !== null) { const n = d.querySelector('[data-desc]'); if (n) { n.value = descNow; n.focus(); } }
    if (hadFocus) { const n = d.querySelector('[data-find]'); n?.focus(); n?.setSelectionRange?.(n.value.length, n.value.length); }
  }
  _html() {
    const i = this.info, s = i?.settings || {}, all = this.clips.all, n = this.pick.size;
    const cols = (i?.sequences || []).filter((x) => x.id !== 'all'), sel = cols.find((c) => c.id === this.col), cl = sel ? this.clips[sel.id] : null;
    const th = (c) => `<span class="th"${c.poster || c.art ? ` style="background-image:url('${cssUrl(c.poster || c.art)}')"` : ''}></span>`;   // a dialog outside the card: not lazy
    const len = (list) => fmtTime(list.reduce((a, c) => a + (Number(c.duration) || 0), 0));
    const memberOf = (key) => cols.filter((c) => (this.clips[c.id] || []).some((x) => x.key === key));
    const libRows = !all ? '<p class="hint">Loading the clips…</p>' : !all.length ? '<p class="hint">No clips in this library.</p>' : all.map((c) => {
      const ed = this.edit === `lib:${c.key}`, hay = `${c.label || ''} ${c.title || ''}`.toLowerCase();
      return `<div class="row${this.pick.has(c.key) ? ' on' : ''}" data-row="${esc(c.key)}" data-hay="${esc(hay)}"${this.filter && !hay.includes(this.filter) ? ' hidden' : ''}>
        <label class="pick" title="Tick"><input type="checkbox" data-pick="${esc(c.key)}"${this.pick.has(c.key) ? ' checked' : ''}></label>${th(c)}
        <div class="t">${ed ? `<input type="text" class="grow" data-labin="${esc(c.key)}" value="${esc(c.label && c.label !== c.title ? c.label : '')}" placeholder="${esc(c.title)}">`
          : `<b title="${esc(c.title)}">${esc(c.label || c.title)}</b>`}
          <small>${esc(c.duration ? fmtTime(c.duration) : '')}${c.label && c.label !== c.title ? ` · Plex: ${esc(c.title)}` : ''}</small>
          ${(() => { const m = memberOf(c.key); return m.length ? `<span class="in">${m.map((x) => `<button class="cchip${x.id === this.col ? ' on' : ''}" data-col="${esc(x.id)}" title="In ${esc(x.title)}: open it">${esc(x.title)}</button>`).join('')}</span>` : ''; })()}</div>
        ${ed ? `<button class="ib" data-labsave="${esc(c.key)}" title="Save the label (empty: the Plex title)"><ha-icon icon="mdi:check"></ha-icon></button><button class="ib" data-labx title="Cancel"><ha-icon icon="mdi:close"></ha-icon></button>`
          : `<button class="ib" data-lab="lib:${esc(c.key)}" title="Label (shown in Plex Center and the popups)"><ha-icon icon="mdi:pencil-outline"></ha-icon></button>`}</div>`;
    }).join('');
    const colRows = !sel ? '' : !cl ? '<p class="hint">Loading…</p>' : !cl.length ? '<p class="hint">Empty. Tick clips on the left, then Add.</p>' : cl.map((c, k) => {
      const ed = this.edit === `col:${c.key}`;
      return `<div class="row">
        <span class="n">${k + 1}</span>${th(c)}<div class="t">${ed ? `<input type="text" class="grow" data-labin="${esc(c.key)}" value="${esc(c.label && c.label !== c.title ? c.label : '')}" placeholder="${esc(c.title)}">`
          : `<b title="${esc(c.title)}">${esc(c.label || c.title)}</b>`}<small>${esc(c.duration ? fmtTime(c.duration) : '')}${c.label && c.label !== c.title ? ` · Plex: ${esc(c.title)}` : ''}</small></div>
        ${ed ? `<button class="ib" data-labsave="${esc(c.key)}" title="Save the label (empty: the Plex title)"><ha-icon icon="mdi:check"></ha-icon></button><button class="ib" data-labx title="Cancel"><ha-icon icon="mdi:close"></ha-icon></button>`
          : `<button class="ib" data-lab="col:${esc(c.key)}" title="Label (the scene name shown in Plex Center and the popups)"><ha-icon icon="mdi:pencil-outline"></ha-icon></button>`}
        <button class="ib" data-move="${esc(c.key)}|up"${k ? '' : ' disabled'} title="Up"><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button class="ib" data-move="${esc(c.key)}|down"${k < cl.length - 1 ? '' : ' disabled'} title="Down"><ha-icon icon="mdi:arrow-down"></ha-icon></button>
        <button class="ib bad" data-rm="${esc(c.key)}" title="Take out of ${esc(sel.title)} (it stays in the library)"><ha-icon icon="mdi:playlist-remove"></ha-icon></button></div>`;
    }).join('');
    const head = !sel ? '' : this.renaming
      ? `<div class="bar"><input type="text" class="grow" data-renin value="${esc(sel.title)}"><button class="btn go" data-rensave>Save</button><button class="btn" data-renx>Cancel</button></div>`
      : this.confirmDel
        ? `<div class="box"><b>Delete "${esc(sel.title)}"?</b><span class="hint">The clips stay in the library; only the collection goes.</span><div class="bar"><button class="btn bad" data-delyes><ha-icon icon="mdi:delete-outline"></ha-icon>Delete it</button><button class="btn" data-delno>Cancel</button></div></div>`
        : `<div class="bar"><h4>${esc(sel.title)}</h4><span class="sub">${cl ? `${cl.length} clip${cl.length === 1 ? '' : 's'} · ${len(cl)}` : ''}</span><span class="sp"></span>
          <button class="btn go" data-add${n ? '' : ' disabled'}><ha-icon icon="mdi:playlist-plus"></ha-icon>Add ${n || ''} ticked</button>
          <button class="btn" data-ren><ha-icon icon="mdi:rename-outline"></ha-icon>Rename</button><button class="btn bad" data-del><ha-icon icon="mdi:delete-outline"></ha-icon>Delete</button></div>
        <textarea class="desc" data-desc rows="2" placeholder="Description (optional): what this demo shows. Saved when you leave the box.">${esc(sel.summary || '')}</textarea>`;
    return `<header class="dmb-top"><div><h2>Demo builder</h2><small>${esc(this.tv.name || this.tv.id)} · library ${esc(s.library || '…')}</small></div><span class="sp"></span>
        ${this.msg ? `<span class="msg${this.bad ? ' bad' : ''}">${esc(this.msg)}</span>` : ''}
        <button class="ib" data-close title="Close (Esc)"><ha-icon icon="mdi:close"></ha-icon></button></header>
      <div class="dmb-body">
        <section class="pane"><div class="bar"><h3>Clips</h3><span class="sub">${all ? `${all.length} · ${len(all)}` : ''}</span><span class="sp"></span>
            <input type="search" data-find placeholder="Find a clip" value="${esc(this.filter)}"></div>
          <div class="bar"><button class="btn" data-tickall><ha-icon icon="mdi:checkbox-multiple-marked-outline"></ha-icon>Tick all shown</button>
            <button class="btn" data-clear${n ? '' : ' disabled'}>Clear${n ? ` (${n})` : ''}</button><span class="sp"></span><span class="sub">${n ? `${n} ticked` : 'Tick clips to add them to a collection.'}</span></div>
          <div class="list" data-scroll="lib">${libRows}</div></section>
        <section class="pane"><div class="bar"><h3>Collections</h3><span class="sub">the sequences you play, each in its own order</span></div>
          <div class="bar">${cols.map((c) => `<button class="btn${c.id === this.col ? ' on' : ''}" data-col="${esc(c.id)}">${esc(c.title)} <span class="c">${c.count ?? ''}</span></button>`).join('') || '<span class="hint">None yet.</span>'}</div>
          <div class="box"><div class="bar"><input type="text" class="grow" data-newname placeholder="New collection name">
            <input type="text" class="grow" data-newdesc placeholder="Description (optional)">
            <button class="btn go" data-create${n ? '' : ' disabled'}><ha-icon icon="mdi:plus"></ha-icon>New collection of ${n || 'the'} ticked</button></div></div>
          ${head}
          <div class="list" data-scroll="col">${sel ? colRows : '<p class="hint">Pick a collection to see its clips and put them in order.</p>'}</div>
          <p class="hint">Collections are Plex collections in the demo library, so every Plex user sees them. "All of ${esc(s.library || 'the library')}" plays the library in Plex's order.</p></section>
      </div>`;
  }
}

if (!customElements.get(CARD_TAG)) customElements.define(CARD_TAG, PlexCenterCard);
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
if (typeof window !== 'undefined') {
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === CARD_TAG)) {
    window.customCards.push({ type: CARD_TAG, name: 'Plex Center Card (Ltek)', preview: false,
      description: 'Browse Plex and play on your TVs. Needs the Plex Center integration.' });
  }
  console.info(`%c PLEX-CENTER-CARD %c ${BUILD_NUMBER} `, 'color:#fff;background:#e5a00d;font-weight:700', 'color:#e5a00d;background:#222');
}
