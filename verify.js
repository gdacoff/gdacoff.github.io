// Checks the single-file portfolio page. Usage: node verify.js [path/to/index.html]
const fs = require('fs');
const vm = require('vm');

const FILE = process.argv[2] || 'index.html';
let ok = true;
function fail(msg) { console.error('FAIL: ' + msg); ok = false; }

if (!fs.existsSync(FILE)) { console.error('FAIL: missing file ' + FILE); process.exit(1); }
const html = fs.readFileSync(FILE, 'utf8');

// ---- Expected content (synced with intentional portfolio updates) ----
const TELEGRAM = 'https://t.me/ready_to_kill_zero';
const PLATFORMS = [
  ['GitHub', 'https://github.com/gdacoff'],
  ['Modrinth', 'https://modrinth.com/user/gdacoff'],
  ['CurseForge', 'https://www.curseforge.com/members/gdacoff/projects'],
  ['TikTok', 'https://tiktok.com/@gdacoff'],
  ['Discord', 'https://discord.com/users/846024512611942401'],
  ['Telegram', TELEGRAM],
  ['SpigotMC', 'https://www.spigotmc.org/members/killerzero_11.2632826/'],
  ['BuiltByBit', 'https://builtbybit.com/members/gdacoff.952782/'],
  ['YouTube', 'https://www.youtube.com/@gdacoff0'],
  ['Twitch', 'https://www.twitch.tv/gdacoff']
];
const PROJECT_TITLES = [
  'KilllTheFrizz',
  'SearchGitKiller',
  'SearchGitKillerApp',
  'KillerMaxCLI',
  'LucasMod',
  'x1.5.9_delta',
  'alpha_deprecated'
];
const TOOLBOX_CATEGORIES = ['Languages', 'Mod loaders', 'Web', 'Tooling'];
const TOOLBOX_ITEMS = [
  'Java', 'Go', 'Rust', 'Python', 'JavaScript',
  'Minecraft Forge', 'Minecraft NeoForge', 'Minecraft Fabric',
  'HTML5', 'CSS3',
  'IntelliJ IDEA', 'VS Code', 'Gradle', 'Git'
];

// ---- Pull the data blocks out of the inline script and evaluate them ----
function grab(name) {
  const start = html.indexOf('var ' + name + ' = ');
  if (start < 0) { fail('data block not found: ' + name); return null; }
  const end = html.indexOf('\n  ];', start);
  if (end < 0) { fail('data block terminator not found: ' + name); return null; }
  const src = html.slice(start, end + 5);
  try { return vm.runInNewContext(src + '; ' + name); }
  catch (e) { fail('data block does not evaluate: ' + name + ' (' + e.message + ')'); return null; }
}
const links = (() => {
  const start = html.indexOf('var LINKS = ');
  const end = html.indexOf('};', start);
  if (start < 0 || end < 0) { fail('LINKS block not found'); return null; }
  try { return vm.runInNewContext(html.slice(start, end + 2) + '; LINKS'); }
  catch (e) { fail('LINKS does not evaluate: ' + e.message); return null; }
})();
const platforms = grab('PLATFORMS');
const projects = grab('PROJECTS');
const toolbox = grab('TOOLBOX');

// ---- Page is self-contained: no local css/js files needed ----
const markup = html.replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, '');
for (const m of markup.matchAll(/(?:href|src)="([^"#]+)"/g)) {
  const u = m[1];
  if (!/^(https?:|mailto:|data:)/.test(u)) fail('relative asset reference (page should be one file): ' + u);
}

// ---- Inline script must parse ----
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (!scripts.length) fail('no inline script found');
scripts.forEach((s, i) => { try { new vm.Script(s); } catch (e) { fail('inline script #' + i + ' has a syntax error: ' + e.message); } });

// ---- Structure ----
const ids = [
  'scene', 'fallback', 'hero', 'about', 'killer', 'projects', 'platforms', 'tech', 'contact',
  'title', 'index', 'killerFamily', 'platformList', 'toolbox', 'menuBtn', 'sheet',
  'support', 'supportLinks', 'wallet', 'walletAddr', 'copyWallet'
];
for (const id of ids) if (!html.includes('id="' + id + '"')) fail('html missing id ' + id);

for (const n of ['About', 'Killer', 'Projects', 'Platforms', 'Toolbox', 'Contact']) {
  if (!html.includes('>' + n + '</a>')) fail('nav link missing: ' + n);
}
for (const t of ['KILLERZERO', 'gdacoff', 'See the projects', 'Message me', 'Message on Telegram', 'Add on Discord', 'Support the projects']) {
  if (!html.includes(t)) fail('copy missing: ' + t);
}
if (!html.includes('github.com/gdacoff')) fail('footer GitHub link missing');

// ---- Guardrails against reintroduced legacy patterns ----
for (const banned of ['Syne', 'Outfit', 'scanlines', 'data-tilt']) {
  if (html.includes(banned)) fail('banned legacy pattern reintroduced: ' + banned);
}

// ---- Platforms ----
if (platforms) {
  if (platforms.length !== PLATFORMS.length) fail('PLATFORMS count expected ' + PLATFORMS.length + ', got ' + platforms.length);
  for (const [name, url] of PLATFORMS) {
    const p = platforms.find(x => (x.name || x.n) === name);
    if (!p) fail('platform missing: ' + name);
    else if ((p.url || p.u) !== url) fail('platform ' + name + ' url expected ' + url + ', got ' + (p.url || p.u));
  }
  const urls = platforms.map(p => p.url || p.u);
  if (new Set(urls).size !== urls.length) fail('duplicate platform urls');
  for (const p of platforms) if (!(p.desc || p.d)) fail('platform ' + (p.name || p.n) + ' lacks description');
}

// ---- Telegram must be the same everywhere ----
const tg = [...new Set([...html.matchAll(/https:\/\/t\.me\/[A-Za-z0-9_]+/g)].map(m => m[0]))];
if (tg.length !== 1 || tg[0] !== TELEGRAM) fail('Telegram links must all be ' + TELEGRAM + ', found: ' + tg.join(', '));

// ---- Projects ----
if (projects) {
  if (projects.length !== PROJECT_TITLES.length) fail('PROJECTS count expected ' + PROJECT_TITLES.length + ', got ' + projects.length);
  for (const t of PROJECT_TITLES) if (!projects.some(p => (p.title || p.t) === t)) fail('project missing: ' + t);
  for (const p of projects) {
    const u = p.url || p.u;
    if (!/^https:\/\/github\.com\/gdacoff\//.test(u)) fail('project ' + (p.title || p.t) + ' has an odd url: ' + u);
  }
}

// ---- Toolbox ----
if (toolbox) {
  const cats = toolbox.map(g => g.category || g.c);
  for (const c of TOOLBOX_CATEGORIES) if (!cats.includes(c)) fail('toolbox category missing: ' + c);
  if (cats.length !== TOOLBOX_CATEGORIES.length) fail('toolbox categories expected ' + TOOLBOX_CATEGORIES.length + ', got ' + cats.length);
  const items = toolbox.flatMap(g => g.items || g.i);
  if (items.length !== TOOLBOX_ITEMS.length) fail('toolbox items expected ' + TOOLBOX_ITEMS.length + ', got ' + items.length);
  for (const n of TOOLBOX_ITEMS) if (!items.includes(n)) fail('toolbox item missing: ' + n);
}

// ---- Support block ----
if (links) {
  for (const k of ['boosty', 'donationalerts']) {
    if (!/^https:\/\//.test(links[k] || '')) fail('LINKS.' + k + ' must be an https URL');
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(links.walletAddress || '')) fail('LINKS.walletAddress is not a valid 0x address');
  if (!links.walletNetwork) fail('LINKS.walletNetwork is empty');
  if (/TRC20|TRON/i.test(links.walletNetwork || '')) fail('0x address cannot receive TRC20; fix walletNetwork');
}

if (!ok) process.exit(1);
console.log('ALL OK');
