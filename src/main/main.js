const { app, BrowserWindow, ipcMain, screen, globalShortcut } = require('electron');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');
const https = require('https');
const fs = require('fs');
const { loadConfig, setConfig } = require('./config');
const { startDiscord } = require('./providers/discord');

const WIN_W = 820;
const WIN_H = 240;

let win = null;
let nativeProc = null;
let cpuTimer = null;
let gpuTimer = null;
let gpuMode = 'none';
let gpuFast = false;
let discord = null;
let artworkEnabled = true;
let lyricsEnabled = true;
let weatherEnabled = true;
let weatherCity = '';
let weatherTimer = null;
let artFetchKey = '';
let lastCpu = cpuSnapshot();

function cpuSnapshot() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const key in cpu.times) total += cpu.times[key];
    idle += cpu.times.idle;
  }
  return { idle, total };
}

function cpuPercent() {
  const cur = cpuSnapshot();
  const idleDelta = cur.idle - lastCpu.idle;
  const totalDelta = cur.total - lastCpu.total;
  lastCpu = cur;
  if (totalDelta <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100)));
}

function memUsage() {
  const total = os.totalmem();
  const used = total - os.freemem();
  const gib = 1024 * 1024 * 1024;
  return {
    pct: Math.round((used / total) * 100),
    usedGb: Math.round((used / gib) * 10) / 10,
    totalGb: Math.round((total / gib) * 10) / 10
  };
}

function windowPosFile() {
  return path.join(app.getPath('userData'), 'window.json');
}

function loadWindowPos() {
  try {
    const data = JSON.parse(fs.readFileSync(windowPosFile(), 'utf8'));
    if (typeof data.x === 'number' && typeof data.y === 'number') return data;
  } catch (e) {}
  return null;
}

function saveWindowPos(bounds) {
  try { fs.writeFileSync(windowPosFile(), JSON.stringify({ x: bounds.x, y: bounds.y })); } catch (e) {}
}

function centerWindow() {
  const b = screen.getPrimaryDisplay().bounds;
  win.setBounds({
    x: Math.round(b.x + (b.width - WIN_W) / 2),
    y: b.y,
    width: WIN_W,
    height: WIN_H
  });
}

function positionWindow() {
  if (!win) return;
  const saved = loadWindowPos();
  if (saved) {
    win.setBounds({ x: saved.x, y: saved.y, width: WIN_W, height: WIN_H });
    return;
  }
  centerWindow();
}

function createWindow() {
  win = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    fullscreenable: false,
    type: 'toolbar',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  positionWindow();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.webContents.on('did-finish-load', () => {
    sendConfig(loadConfig());
  });
  win.once('ready-to-show', () => win.show());
}

function helperPath(name) {
  return path.join(__dirname, 'helpers', name).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
}

function startNative() {
  const script = helperPath('native-agent.ps1');
  nativeProc = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script
  ], { windowsHide: true });

  let buffer = '';
  nativeProc.stdout.setEncoding('utf8');
  nativeProc.stdout.on('data', (chunk) => {
    buffer += chunk;
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      try {
        const data = JSON.parse(line);
        if (win && !win.isDestroyed()) win.webContents.send('data:native', data);
        maybeFetchTrackExtras(data);
      } catch (e) {}
    }
  });
  nativeProc.on('exit', () => { nativeProc = null; });
  nativeProc.on('error', () => { nativeProc = null; });
}

function runControl(args) {
  const script = helperPath('control.ps1');
  const proc = spawn('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...args
  ], { windowsHide: true });
  proc.on('error', () => {});
}

function detectGpu() {
  try {
    const probe = spawnSync('nvidia-smi', ['--version'], { windowsHide: true });
    if (!probe.error && probe.status === 0) { gpuMode = 'nvidia'; return; }
  } catch (e) {}
  gpuMode = 'counter';
}

function sendGpu(gpu) {
  if (win && !win.isDestroyed()) win.webContents.send('data:gpu', gpu);
}

function pollGpuOnce() {
  if (gpuMode === 'nvidia') {
    const proc = spawn('nvidia-smi', [
      '--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'
    ], { windowsHide: true });
    let out = '';
    proc.stdout.on('data', (d) => { out += d; });
    proc.on('error', () => {});
    proc.on('close', () => {
      const line = out.split('\n')[0].trim();
      if (!line) return;
      const parts = line.split(',').map((s) => parseInt(s.trim(), 10));
      sendGpu({ util: parts[0], memUsed: parts[1], memTotal: parts[2], temp: parts[3] });
    });
  } else if (gpuMode === 'counter') {
    const ps = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
      "$s=(Get-Counter '\\GPU Engine(*)\\Utilization Percentage').CounterSamples; ($s|Measure-Object -Property CookedValue -Maximum).Maximum"
    ], { windowsHide: true });
    let out = '';
    ps.stdout.on('data', (d) => { out += d; });
    ps.on('error', () => {});
    ps.on('close', () => {
      const value = parseFloat(String(out).trim());
      if (!Number.isNaN(value)) sendGpu({ util: Math.round(value), memUsed: null, memTotal: null });
    });
  }
}

function scheduleGpu() {
  if (gpuTimer) { clearInterval(gpuTimer); gpuTimer = null; }
  if (gpuMode === 'none') return;
  gpuTimer = setInterval(pollGpuOnce, gpuFast ? 2000 : 8000);
}

function setGpuFast(fast) {
  if (gpuFast === fast) return;
  gpuFast = fast;
  scheduleGpu();
}

function startGpu() {
  if (gpuMode === 'none') return;
  pollGpuOnce();
  scheduleGpu();
}

function stopGpu() {
  if (gpuTimer) { clearInterval(gpuTimer); gpuTimer = null; }
}

function downloadArtwork(url, key) {
  https.get(url, (res) => {
    if (res.statusCode !== 200) { res.resume(); return; }
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => {
      const buffer = Buffer.concat(chunks);
      const mime = res.headers['content-type'] || 'image/jpeg';
      const dataUrl = 'data:' + mime + ';base64,' + buffer.toString('base64');
      if (win && !win.isDestroyed()) win.webContents.send('data:art', { key, url: dataUrl });
    });
  }).on('error', () => {});
}

function fetchItunes(term, key, onMiss) {
  const url = 'https://itunes.apple.com/search?term=' + encodeURIComponent(term) + '&entity=song&limit=1';
  https.get(url, (res) => {
    let raw = '';
    res.on('data', (c) => { raw += c; });
    res.on('end', () => {
      try {
        const json = JSON.parse(raw);
        const item = json.results && json.results[0];
        if (item && item.artworkUrl100) {
          downloadArtwork(item.artworkUrl100.replace('100x100bb', '300x300bb'), key);
          return;
        }
      } catch (e) {}
      if (onMiss) onMiss();
    });
  }).on('error', () => { if (onMiss) onMiss(); });
}

function fetchDeezer(term, key) {
  const url = 'https://api.deezer.com/search?q=' + encodeURIComponent(term) + '&limit=1';
  https.get(url, (res) => {
    let raw = '';
    res.on('data', (c) => { raw += c; });
    res.on('end', () => {
      try {
        const json = JSON.parse(raw);
        const item = json.data && json.data[0];
        const cover = item && item.album && (item.album.cover_big || item.album.cover_medium);
        if (cover) downloadArtwork(cover, key);
      } catch (e) {}
    });
  }).on('error', () => {});
}

function fetchArtwork(title, artist, key) {
  const term = ((artist ? artist + ' ' : '') + title).trim();
  if (!term) return;
  fetchItunes(term, key, () => fetchDeezer(term, key));
}

function httpsGetJson(url, headers, cb) {
  https.get(url, { headers: headers || {} }, (res) => {
    let raw = '';
    res.on('data', (c) => { raw += c; });
    res.on('end', () => { try { cb(JSON.parse(raw)); } catch (e) { cb(null); } });
  }).on('error', () => cb(null));
}

function parseLrc(lrc) {
  const out = [];
  const re = /\[(\d+):(\d+)(?:[.:](\d+))?\]/g;
  String(lrc).split('\n').forEach((line) => {
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(line)) !== null) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const frac = m[3] ? parseInt((m[3] + '000').slice(0, 3), 10) : 0;
      out.push({ t: (min * 60 + sec) * 1000 + frac, text });
    }
  });
  out.sort((a, b) => a.t - b.t);
  return out;
}

function sendLyrics(key, synced) {
  const lines = parseLrc(synced);
  if (lines.length && win && !win.isDestroyed()) win.webContents.send('data:lyrics', { key, lines });
}

function fetchLyrics(title, artist, durationSec, key) {
  const ua = { 'User-Agent': 'DynamicIsland/0.1 (personal use)' };
  const url = 'https://lrclib.net/api/get?artist_name=' + encodeURIComponent(artist || '') +
    '&track_name=' + encodeURIComponent(title || '') + (durationSec ? '&duration=' + durationSec : '');
  httpsGetJson(url, ua, (json) => {
    if (json && json.syncedLyrics) { sendLyrics(key, json.syncedLyrics); return; }
    const searchUrl = 'https://lrclib.net/api/search?q=' + encodeURIComponent(((artist ? artist + ' ' : '') + title).trim());
    httpsGetJson(searchUrl, ua, (arr) => {
      if (Array.isArray(arr)) {
        const hit = arr.find((x) => x && x.syncedLyrics);
        if (hit) sendLyrics(key, hit.syncedLyrics);
      }
    });
  });
}

function weatherAt(lat, lon, city) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat +
    '&longitude=' + lon + '&current=temperature_2m,weather_code';
  httpsGetJson(url, {}, (w) => {
    if (w && w.current && win && !win.isDestroyed()) {
      win.webContents.send('data:weather', {
        temp: Math.round(w.current.temperature_2m),
        code: w.current.weather_code,
        city
      });
    }
  });
}

function fetchWeather() {
  if (weatherCity) {
    httpsGetJson('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(weatherCity), {}, (g) => {
      const r = g && g.results && g.results[0];
      if (r) weatherAt(r.latitude, r.longitude, r.name);
    });
    return;
  }
  httpsGetJson('https://ipwho.is/', {}, (geo) => {
    if (geo && geo.success && typeof geo.latitude === 'number') weatherAt(geo.latitude, geo.longitude, geo.city);
  });
}

function startWeather() {
  if (!weatherEnabled || weatherTimer) return;
  fetchWeather();
  weatherTimer = setInterval(fetchWeather, 15 * 60 * 1000);
}

function maybeFetchTrackExtras(data) {
  const media = data && data.media;
  if (!media || !media.title) return;
  const key = (media.title || '') + '|' + (media.artist || '');
  if (key === artFetchKey) return;
  artFetchKey = key;
  if (lyricsEnabled) fetchLyrics(media.title, media.artist, Math.round((media.durationMs || 0) / 1000), key);
  if (artworkEnabled && !media.art) fetchArtwork(media.title, media.artist, key);
}

function startProviders() {
  const config = loadConfig();
  artworkEnabled = config.artwork !== false;
  lyricsEnabled = config.lyrics !== false;
  weatherEnabled = config.weather !== false;
  weatherCity = config.weatherCity || '';
  detectGpu();
  startGpu();
  startNative();
  startWeather();
  cpuTimer = setInterval(() => {
    if (win && !win.isDestroyed()) win.webContents.send('data:system', { cpu: cpuPercent(), mem: memUsage() });
  }, 1500);

  if (config.discord && config.discord.clientId) {
    discord = startDiscord(config.discord, app.getPath('userData'), (status) => {
      if (win && !win.isDestroyed()) win.webContents.send('data:discord', status);
    });
  }
}

function registerIpc() {
  ipcMain.on('island:set-ignore-mouse', (_e, ignore) => {
    if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!!ignore, { forward: true });
  });
  ipcMain.on('media:control', (_e, action) => {
    const allowed = ['playpause', 'next', 'prev'];
    if (allowed.includes(action)) runControl([action]);
  });
  ipcMain.on('volume:set', (_e, value) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    runControl(['setvol', String(clamped)]);
  });
  ipcMain.on('volume:mute-toggle', () => runControl(['mute']));
  ipcMain.on('media:seek', (_e, ms) => {
    const value = Math.max(0, Math.round(Number(ms) || 0));
    runControl(['seek', String(value)]);
  });
  ipcMain.on('island:view', (_e, view) => {
    setGpuFast(view === 'system');
  });
  ipcMain.on('config:set', (_e, payload) => {
    if (!payload || typeof payload.key !== 'string') return;
    const allowed = ['weather', 'lyrics', 'artwork', 'battery', 'autostart'];
    if (!allowed.includes(payload.key)) return;
    const value = !!payload.value;
    const cfg = setConfig(payload.key, value);
    applyConfigLive(payload.key, value);
    sendConfig(cfg);
  });
  ipcMain.on('discord:mute', () => { if (discord && discord.toggleMute) discord.toggleMute(); });
  ipcMain.on('discord:deaf', () => { if (discord && discord.toggleDeaf) discord.toggleDeaf(); });
  ipcMain.on('window:move-by', (_e, delta) => {
    if (!win || !delta) return;
    const b = win.getBounds();
    win.setBounds({ x: b.x + Math.round(delta.dx || 0), y: b.y + Math.round(delta.dy || 0), width: b.width, height: b.height });
  });
  ipcMain.on('window:drag-end', () => {
    if (!win) return;
    const b = win.getBounds();
    const area = screen.getDisplayMatching(b).bounds;
    let x = b.x;
    let y = b.y;
    const centerX = Math.round(area.x + (area.width - WIN_W) / 2);
    if (Math.abs(x - centerX) < 45) x = centerX;
    const topY = area.y;
    if (Math.abs(y - topY) < 40) y = topY;
    if (x !== b.x || y !== b.y) win.setBounds({ x, y, width: b.width, height: b.height });
    saveWindowPos(win.getBounds());
  });
  ipcMain.on('app:quit', () => app.quit());
}

function applyAutostart() {
  const config = loadConfig();
  const enabled = config.autostart !== false;
  const opts = { openAtLogin: enabled };
  if (process.env.PORTABLE_EXECUTABLE_FILE) {
    opts.path = process.env.PORTABLE_EXECUTABLE_FILE;
  } else if (!app.isPackaged) {
    opts.path = process.execPath;
    opts.args = enabled ? [path.resolve(__dirname, '..', '..')] : [];
  }
  try {
    app.setLoginItemSettings(opts);
  } catch (e) {}
}

function sendConfig(cfg) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('data:config', {
    accent: cfg.accent || '#ffb02e',
    battery: cfg.battery !== false,
    weather: cfg.weather !== false,
    lyrics: cfg.lyrics !== false,
    artwork: cfg.artwork !== false,
    autostart: cfg.autostart !== false
  });
}

function applyConfigLive(key, value) {
  if (key === 'artwork') artworkEnabled = value;
  else if (key === 'lyrics') lyricsEnabled = value;
  else if (key === 'weather') {
    weatherEnabled = value;
    if (value) startWeather();
    else if (weatherTimer) { clearInterval(weatherTimer); weatherTimer = null; }
  } else if (key === 'autostart') applyAutostart();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (!win.isVisible()) win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    registerIpc();
    applyAutostart();
    startProviders();

    screen.on('display-metrics-changed', positionWindow);
    screen.on('display-added', positionWindow);
    screen.on('display-removed', positionWindow);

    globalShortcut.register('Control+Alt+Q', () => app.quit());
    globalShortcut.register('Control+Alt+I', () => {
      if (!win) return;
      if (win.isVisible()) win.hide();
      else win.show();
    });
    globalShortcut.register('Control+Alt+R', () => {
      try { fs.unlinkSync(windowPosFile()); } catch (e) {}
      centerWindow();
    });
  });

  app.on('window-all-closed', () => app.quit());

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (cpuTimer) clearInterval(cpuTimer);
    if (weatherTimer) clearInterval(weatherTimer);
    stopGpu();
    if (nativeProc) { try { nativeProc.kill(); } catch (e) {} }
    if (discord) { try { discord.stop(); } catch (e) {} }
  });
}
