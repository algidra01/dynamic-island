const api = window.island;
const islandEl = document.getElementById('island');

const ACTIVITY_ICONS = {
  discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.3 5.3A16.9 16.9 0 0 0 15 4l-.2.4a14 14 0 0 1 3.7 1.2 12 12 0 0 0-10.9 0A14 14 0 0 1 11.2 4.4L11 4a16.9 16.9 0 0 0-4.3 1.3C3.6 9.5 2.8 13.6 3.1 17.6a17 17 0 0 0 5.2 2.6l.7-1.1a11 11 0 0 1-1.9-.9l.5-.3a12 12 0 0 0 9.8 0l.5.3a11 11 0 0 1-1.9.9l.7 1.1a17 17 0 0 0 5.2-2.6c.4-4.7-.8-8.8-2.6-12.3zM9.5 15.3c-1 0-1.9-1-1.9-2.1 0-1.2.8-2.1 1.9-2.1s1.9 1 1.9 2.1c0 1.2-.8 2.1-1.9 2.1zm5 0c-1 0-1.9-1-1.9-2.1 0-1.2.8-2.1 1.9-2.1s1.9 1 1.9 2.1c0 1.2-.8 2.1-1.9 2.1z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.83.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.83-.43A2.5 2.5 0 0 0 21.6 16.8 26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z"/></svg>',
  spotify: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.43a.62.62 0 0 1-.86.21c-2.35-1.44-5.3-1.76-8.79-.96a.62.62 0 1 1-.28-1.21c3.8-.87 7.08-.5 9.72 1.11.3.18.39.57.21.85zm1.23-2.74a.78.78 0 0 1-1.07.26c-2.69-1.66-6.8-2.14-9.98-1.17a.78.78 0 1 1-.45-1.49c3.63-1.1 8.15-.56 11.24 1.33.36.22.48.7.26 1.07zm.1-2.85C14.8 8.95 9.3 8.77 6.2 9.71a.93.93 0 1 1-.54-1.79c3.56-1.08 9.65-.86 13.45 1.39a.94.94 0 0 1-.95 1.6z"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>'
};

const el = {
  cTime: document.getElementById('cTime'),
  cSide: document.getElementById('cSide'),
  compactApp: document.getElementById('compactApp'),
  appImg: document.getElementById('appImg'),
  appName: document.getElementById('appName'),
  mApp: document.getElementById('mApp'),
  mTitle: document.getElementById('mTitle'),
  mArtist: document.getElementById('mArtist'),
  mArt: document.getElementById('mArt'),
  mArtImg: document.getElementById('mArtImg'),
  mediaBg: document.getElementById('mediaBg'),
  mFill: document.getElementById('mFill'),
  mScrub: document.getElementById('mScrub'),
  mLyric: document.getElementById('mLyric'),
  mPlay: document.getElementById('mPlay'),
  mPrev: document.getElementById('mPrev'),
  mNext: document.getElementById('mNext'),
  sTime: document.getElementById('sTime'),
  sDate: document.getElementById('sDate'),
  sWeather: document.getElementById('sWeather'),
  sNet: document.getElementById('sNet'),
  batVal: document.getElementById('batVal'),
  batFill: document.getElementById('batFill'),
  volStat: document.getElementById('volStat'),
  volVal: document.getElementById('volVal'),
  volFill: document.getElementById('volFill'),
  cpuVal: document.getElementById('cpuVal'),
  cpuFill: document.getElementById('cpuFill'),
  ramStat: document.getElementById('ramStat'),
  ramVal: document.getElementById('ramVal'),
  ramFill: document.getElementById('ramFill'),
  gpuStat: document.getElementById('gpuStat'),
  gpuVal: document.getElementById('gpuVal'),
  gpuFill: document.getElementById('gpuFill'),
  gpuTemp: document.getElementById('gpuTemp'),
  dStatus: document.getElementById('dStatus'),
  dSub: document.getElementById('dSub'),
  dAvatars: document.getElementById('dAvatars'),
  dMute: document.getElementById('dMute'),
  dDeaf: document.getElementById('dDeaf'),
  vTrackFill: document.getElementById('vTrackFill'),
  vPct: document.getElementById('vPct'),
  alertMsg: document.getElementById('alertMsg'),
  alertIc: document.getElementById('alertIc'),
  gearBtn: document.getElementById('gearBtn')
};

const state = {
  volume: null,
  muted: false,
  media: null,
  art: '',
  cpu: null,
  mem: null,
  gpu: null,
  net: null,
  discord: null
};

const mediaBase = { pos: 0, dur: 0, at: 0, playing: false };
const artMap = {};
let currentArtKey = '';
const lyricsMap = {};
let currentLyrics = null;
let lastLyricText = '';
let currentApp = null;
let appIcon = '';

let view = 'compact';
let pointerInside = false;
let collapseTimer = null;
let lastIgnore = true;
let volumePending = null;
let volumeTimer = null;

const VIEW_CLASSES = ['state-compact', 'state-media', 'state-system', 'state-discord', 'state-volume', 'state-alert', 'state-settings', 'state-app'];

let peekTimer = null;
let lastAgentVolume = null;
let lastMuted = null;
let gpuHot = false;
let battLow = false;
let batteryEnabled = true;
let dragArmed = false;
let dragging = false;
let suppressClick = false;
let dragDownPos = { x: 0, y: 0 };
let dragLastPos = { x: 0, y: 0 };

function availablePanels() {
  const panels = [];
  if (state.media) panels.push('media');
  panels.push('system');
  if (state.discord && state.discord.inCall) panels.push('discord');
  if (currentApp) panels.push('app');
  return panels;
}

function primaryPanel() {
  if (state.discord && state.discord.inCall) return 'discord';
  if (state.media) return 'media';
  return 'system';
}

function setView(next) {
  if (view === next) return;
  VIEW_CLASSES.forEach((cls) => islandEl.classList.remove(cls));
  islandEl.classList.add('state-' + next);
  islandEl.dataset.view = next;
  view = next;
  api.sendView(next);
  updateScrubLoop();
}

function ensureValidView() {
  if (!pointerInside) return;
  if (view === 'settings' || view === 'volume' || view === 'alert') return;
  if (!availablePanels().includes(view)) setView(primaryPanel());
}

function setIgnore(ignore) {
  if (ignore === lastIgnore) return;
  lastIgnore = ignore;
  api.setIgnoreMouse(ignore);
}

function pointerOverIsland(x, y) {
  const rect = islandEl.getBoundingClientRect();
  const pad = 10;
  return x >= rect.left - pad && x <= rect.right + pad && y >= rect.top - pad && y <= rect.bottom + pad;
}

function onPointerEnter() {
  if (collapseTimer) { clearTimeout(collapseTimer); collapseTimer = null; }
  if (peekTimer) { clearTimeout(peekTimer); peekTimer = null; }
  if (!pointerInside) {
    pointerInside = true;
    setView(primaryPanel());
  }
}

function onPointerLeave() {
  if (!pointerInside) return;
  pointerInside = false;
  if (collapseTimer) clearTimeout(collapseTimer);
  collapseTimer = setTimeout(() => { setView('compact'); collapseTimer = null; }, 440);
}

window.addEventListener('mousemove', (e) => {
  if (dragging) return;
  const over = pointerOverIsland(e.clientX, e.clientY);
  setIgnore(!over);
  if (over) onPointerEnter();
  else onPointerLeave();
});

islandEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (e.target.closest('.ctl') || e.target.closest('.dot-close') || e.target.closest('#volStat') || e.target.closest('#mScrub') || e.target.closest('.d-btn') || e.target.closest('.dot-gear') || e.target.closest('.toggle')) return;
  dragArmed = true;
  dragging = false;
  dragDownPos = { x: e.screenX, y: e.screenY };
  dragLastPos = { x: e.screenX, y: e.screenY };
  islandEl.setPointerCapture(e.pointerId);
});

islandEl.addEventListener('pointermove', (e) => {
  if (!dragArmed) return;
  if (!dragging) {
    const dist = Math.abs(e.screenX - dragDownPos.x) + Math.abs(e.screenY - dragDownPos.y);
    if (dist < 4) return;
    dragging = true;
    islandEl.classList.add('dragging');
  }
  const dx = e.screenX - dragLastPos.x;
  const dy = e.screenY - dragLastPos.y;
  dragLastPos = { x: e.screenX, y: e.screenY };
  api.moveBy(dx, dy);
});

islandEl.addEventListener('pointerup', (e) => {
  if (islandEl.hasPointerCapture(e.pointerId)) islandEl.releasePointerCapture(e.pointerId);
  if (dragging) {
    suppressClick = true;
    api.dragEnd();
  }
  dragArmed = false;
  dragging = false;
  islandEl.classList.remove('dragging');
});

document.addEventListener('mouseleave', () => {
  setIgnore(true);
  onPointerLeave();
});

islandEl.addEventListener('click', (e) => {
  if (suppressClick) { suppressClick = false; return; }
  if (e.target.closest('.ctl') || e.target.closest('.dot-close') || e.target.closest('#volStat') || e.target.closest('#mScrub') || e.target.closest('.d-btn') || e.target.closest('.dot-gear') || e.target.closest('.toggle')) return;
  if (view === 'compact' || view === 'settings') return;
  const panels = availablePanels();
  const index = panels.indexOf(view);
  setView(panels[(index + 1) % panels.length]);
});

islandEl.addEventListener('wheel', (e) => {
  if (e.target.closest('#volStat')) return;
  if (view === 'compact') return;
  e.preventDefault();
  const panels = availablePanels();
  if (panels.length < 2) return;
  const index = panels.indexOf(view);
  const dir = e.deltaY > 0 ? 1 : -1;
  setView(panels[(index + dir + panels.length) % panels.length]);
}, { passive: false });

el.mPlay.addEventListener('click', (e) => { e.stopPropagation(); api.mediaControl('playpause'); });
el.mPrev.addEventListener('click', (e) => { e.stopPropagation(); api.mediaControl('prev'); });
el.mNext.addEventListener('click', (e) => { e.stopPropagation(); api.mediaControl('next'); });

el.dMute.addEventListener('click', (e) => { e.stopPropagation(); api.discordMute(); });
el.dDeaf.addEventListener('click', (e) => { e.stopPropagation(); api.discordDeaf(); });

el.mScrub.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!state.media || mediaBase.dur <= 0) return;
  const rect = el.mScrub.getBoundingClientRect();
  let frac = (e.clientX - rect.left) / rect.width;
  frac = Math.max(0, Math.min(1, frac));
  const ms = Math.round(frac * mediaBase.dur);
  api.seek(ms);
  mediaBase.pos = ms;
  mediaBase.at = performance.now();
  el.mFill.style.width = (frac * 100) + '%';
});

el.volStat.addEventListener('click', (e) => { e.stopPropagation(); api.muteToggle(); });
el.volStat.addEventListener('wheel', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const base = volumePending !== null ? volumePending : (state.volume || 0);
  const next = Math.max(0, Math.min(100, base + (e.deltaY < 0 ? 5 : -5)));
  volumePending = next;
  state.volume = next;
  state.muted = false;
  applyVolume();
  if (volumeTimer) clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => { api.setVolume(next); volumePending = null; }, 180);
}, { passive: false });

document.querySelectorAll('.dot-close').forEach((btn) => {
  btn.addEventListener('click', (e) => { e.stopPropagation(); api.quit(); });
});

function appLabel(appId) {
  const id = String(appId || '').toLowerCase();
  if (id.includes('spotify') || id.includes('spotishka')) return 'Spotify';
  if (id.includes('msedge') || id.includes('edge')) return 'Microsoft Edge';
  if (id.includes('chrome')) return 'Google Chrome';
  if (id.includes('firefox') || id.includes('308046b0af4a39cb')) return 'Firefox';
  if (id.includes('vlc')) return 'VLC';
  if (id.includes('zune') || id.includes('media.player')) return 'Media Player';
  if (id.includes('yandex')) return 'Яндекс Музыка';
  if (id.includes('apple') || id.includes('itunes')) return 'Apple Music';
  if (!id) return 'NOW PLAYING';
  const cut = id.split('!')[0].split('_')[0].replace(/\.exe$/, '').trim();
  return cut || 'NOW PLAYING';
}

let lastGlowUrl = '';

function updateGlow(url) {
  if (url === lastGlowUrl) return;
  lastGlowUrl = url;
  if (!url) { islandEl.style.removeProperty('--glow'); return; }
  const img = new Image();
  img.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        const cr = data[i];
        const cg = data[i + 1];
        const cb = data[i + 2];
        if (Math.max(cr, cg, cb) < 28 || Math.min(cr, cg, cb) > 235) continue;
        r += cr;
        g += cg;
        b += cb;
        n += 1;
      }
      if (n === 0) { islandEl.style.removeProperty('--glow'); return; }
      islandEl.style.setProperty('--glow', 'rgba(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ',0.42)');
    } catch (e) {}
  };
  img.src = url;
}

function setArt(url) {
  updateGlow(url);
  if (url) {
    el.mArtImg.src = url;
    el.mArt.classList.add('has-art');
    el.mediaBg.style.backgroundImage = 'url("' + url + '")';
    el.mediaBg.classList.add('on');
  } else {
    el.mArtImg.removeAttribute('src');
    el.mArt.classList.remove('has-art');
    el.mediaBg.style.backgroundImage = '';
    el.mediaBg.classList.remove('on');
  }
}

function setPlayIcon(playing) {
  el.mPlay.classList.toggle('is-playing', playing);
}

function mediaActivity() {
  if (!state.media || !state.media.playing) return null;
  const app = String(state.media.app || '').toLowerCase();
  if (app.includes('spotify') || app.includes('spotishka')) return 'spotify';
  if (app.includes('chrome') || app.includes('edge') || app.includes('brave') ||
      app.includes('firefox') || app.includes('opera') || app.includes('vivaldi') ||
      app.includes('308046b0af4a39cb')) return 'youtube';
  return 'music';
}

function renderActivities() {
  const acts = [];
  const media = mediaActivity();
  if (media) acts.push({ kind: media, speaking: false });
  if (state.discord && state.discord.inCall) {
    acts.push({ kind: 'discord', speaking: !!state.discord.speaking });
  }
  el.cSide.replaceChildren();
  if (acts.length === 0) {
    const dot = document.createElement('span');
    dot.className = 'ndot';
    el.cSide.appendChild(dot);
    return;
  }
  for (const a of acts) {
    if (!ACTIVITY_ICONS[a.kind]) continue;
    const badge = document.createElement('span');
    badge.className = 'act ' + a.kind + (a.speaking ? ' speaking' : '');
    badge.innerHTML = ACTIVITY_ICONS[a.kind];
    el.cSide.appendChild(badge);
  }
}

function applyMedia() {
  const playing = !!(state.media && state.media.playing);
  islandEl.classList.toggle('playing', playing);
  setPlayIcon(playing);
  renderActivities();

  const media = state.media;
  if (!media) {
    el.mApp.textContent = 'NOW PLAYING';
    el.mTitle.textContent = 'Ничего не играет';
    el.mArtist.textContent = '';
    el.mFill.style.width = '0%';
    el.mLyric.textContent = '';
    lastLyricText = '';
    setArt('');
    return;
  }
  el.mApp.textContent = appLabel(media.app);
  el.mTitle.textContent = media.title || 'Без названия';
  el.mArtist.textContent = media.artist || '';
  setArt(state.art);
}

function applyVolume() {
  if (typeof state.volume === 'number') {
    const value = Math.round(state.volume);
    el.volVal.textContent = state.muted ? 'MUTE' : value + '%';
    el.volFill.style.width = (state.muted ? 0 : value) + '%';
  } else {
    el.volVal.textContent = '--';
    el.volFill.style.width = '0%';
  }
}

function applyVolumeHud() {
  islandEl.classList.toggle('vol-muted', state.muted);
  if (typeof state.volume === 'number') {
    const value = Math.round(state.volume);
    el.vPct.textContent = state.muted ? '0' : value + '%';
    el.vTrackFill.style.width = (state.muted ? 0 : value) + '%';
  }
}

function peek(targetView, ms) {
  if (pointerInside) return;
  if (collapseTimer) { clearTimeout(collapseTimer); collapseTimer = null; }
  setView(targetView);
  if (peekTimer) clearTimeout(peekTimer);
  peekTimer = setTimeout(() => {
    peekTimer = null;
    if (!pointerInside) setView('compact');
  }, ms);
}

function fmtMbit(bps) {
  const m = (bps * 8) / 1000000;
  if (m >= 10) return String(Math.round(m));
  return m.toFixed(1);
}

function applyNet() {
  if (!state.net) { el.sNet.textContent = ''; return; }
  el.sNet.textContent = '↓ ' + fmtMbit(state.net.down) + '  ↑ ' + fmtMbit(state.net.up) + ' Мбит/с';
}

function applyApp() {
  if (!currentApp) return;
  el.appName.textContent = currentApp.name || '-';
  if (currentApp.icon) {
    el.appImg.src = currentApp.icon;
    el.compactApp.src = currentApp.icon;
    el.compactApp.classList.add('on');
  } else {
    el.compactApp.classList.remove('on');
  }
}

function peekAlert(icon, message) {
  el.alertIc.textContent = icon;
  el.alertMsg.textContent = message;
  peek('alert', 3500);
}

function applyCpu() {
  if (typeof state.cpu === 'number') {
    el.cpuVal.textContent = state.cpu + '%';
    el.cpuFill.style.width = state.cpu + '%';
  }
}

function applyMem() {
  const mem = state.mem;
  if (!mem) return;
  el.ramVal.textContent = mem.pct + '%';
  el.ramFill.style.width = mem.pct + '%';
  el.ramStat.title = mem.usedGb + ' / ' + mem.totalGb + ' ГБ';
}

function applyGpu() {
  const gpu = state.gpu;
  if (!gpu || typeof gpu.util !== 'number') {
    el.gpuVal.textContent = '--';
    el.gpuFill.style.width = '0%';
    el.gpuTemp.textContent = '';
    el.gpuStat.removeAttribute('title');
    return;
  }
  el.gpuVal.textContent = gpu.util + '%';
  el.gpuFill.style.width = gpu.util + '%';
  el.gpuTemp.textContent = (typeof gpu.temp === 'number') ? gpu.temp + '°' : '';
  if (gpu.memTotal) {
    const usedGb = Math.round((gpu.memUsed / 1024) * 10) / 10;
    const totalGb = Math.round((gpu.memTotal / 1024) * 10) / 10;
    el.gpuStat.title = usedGb + ' / ' + totalGb + ' ГБ VRAM';
  } else {
    el.gpuStat.removeAttribute('title');
  }
}

function renderAvatars(participants) {
  el.dAvatars.replaceChildren();
  (participants || []).forEach((p) => {
    const av = document.createElement('div');
    av.className = 'd-av' + (p.speaking ? ' speaking' : '');
    if (p.avatar) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = p.avatar;
      av.appendChild(img);
    }
    el.dAvatars.appendChild(av);
  });
}

function applyDiscord() {
  const data = state.discord;
  islandEl.classList.toggle('dspeaking', !!(data && data.speaking));
  renderActivities();
  if (!data || !data.inCall) {
    el.dStatus.textContent = 'Не в звонке';
    el.dSub.textContent = '';
    el.dAvatars.replaceChildren();
    el.dMute.classList.remove('active');
    el.dDeaf.classList.remove('active');
    return;
  }
  el.dStatus.textContent = data.channel || 'В голосовом канале';
  let sub = data.count ? data.count + ' участников' : '';
  if (data.speakingName) sub = data.speakingName + ' говорит';
  else if (data.selfDeaf) sub = 'Звук выключен';
  else if (data.selfMute) sub = 'Микрофон выключен';
  el.dSub.textContent = sub;
  renderAvatars(data.participants);
  el.dMute.classList.toggle('active', !!data.selfMute);
  el.dDeaf.classList.toggle('active', !!data.selfDeaf);
}

api.onNative((d) => {
  if (!d) return;

  const newVolume = (typeof d.volume === 'number') ? d.volume : (d.volume === null ? null : state.volume);
  const newMuted = !!d.muted;
  const volChanged = (typeof newVolume === 'number' && lastAgentVolume !== null && newVolume !== lastAgentVolume);
  const muteChanged = (lastMuted !== null && newMuted !== lastMuted);
  state.volume = newVolume;
  state.muted = newMuted;
  if (typeof newVolume === 'number') lastAgentVolume = newVolume;
  lastMuted = newMuted;

  if ('media' in d) {
    if (d.media) {
      const key = (d.media.title || '') + '|' + (d.media.artist || '');
      currentArtKey = key;
      if (d.media.artChanged && d.media.art) artMap[key] = d.media.art;
      currentLyrics = lyricsMap[key] || null;
      state.media = d.media;
      state.art = artMap[key] || '';
      mediaBase.pos = d.media.positionMs || 0;
      mediaBase.dur = d.media.durationMs || 0;
      mediaBase.at = performance.now();
      mediaBase.playing = !!d.media.playing;
    } else {
      state.media = null;
      currentArtKey = '';
      state.art = '';
      currentLyrics = null;
    }
  }

  if ('net' in d) {
    state.net = d.net;
    applyNet();
  }

  if ('app' in d && d.app) {
    if (d.app.iconChanged) appIcon = d.app.icon || '';
    currentApp = { name: d.app.name || '', icon: appIcon };
    applyApp();
  }

  applyMedia();
  applyVolume();
  applyVolumeHud();
  updateScrubLoop();
  ensureValidView();

  if (volChanged || muteChanged) peek('volume', 1300);
});

api.onArt((d) => {
  if (!d || !d.key || !d.url) return;
  artMap[d.key] = d.url;
  if (d.key === currentArtKey) {
    state.art = d.url;
    applyMedia();
  }
});

api.onLyrics((d) => {
  if (!d || !d.key || !Array.isArray(d.lines)) return;
  lyricsMap[d.key] = d.lines;
  if (d.key === currentArtKey) currentLyrics = d.lines;
});

function weatherEmoji(code) {
  if (code === 0) return '☀';
  if (code <= 2) return '🌤';
  if (code === 3) return '☁';
  if (code <= 48) return '🌫';
  if (code <= 67) return '🌧';
  if (code <= 77) return '❄';
  if (code <= 82) return '🌧';
  if (code <= 86) return '🌨';
  return '⛈';
}

api.onWeather((d) => {
  if (!d || typeof d.temp !== 'number') return;
  el.sWeather.textContent = weatherEmoji(d.code) + ' ' + d.temp + '°';
});

api.onSystem((d) => {
  if (!d) return;
  if (typeof d.cpu === 'number') {
    state.cpu = d.cpu;
    applyCpu();
  }
  if (d.mem) {
    state.mem = d.mem;
    applyMem();
  }
});

api.onGpu((d) => {
  state.gpu = d;
  applyGpu();
  if (d && typeof d.temp === 'number') {
    if (d.temp >= 80 && !gpuHot) { gpuHot = true; peekAlert('🔥', 'GPU перегрев ' + d.temp + '°'); }
    else if (d.temp < 75) { gpuHot = false; }
  }
});

function renderToggles(cfg) {
  document.querySelectorAll('.toggle').forEach((t) => {
    t.classList.toggle('on', cfg[t.dataset.key] !== false);
  });
}

api.onConfig((d) => {
  if (!d) return;
  if (d.accent) document.documentElement.style.setProperty('--amber', d.accent);
  batteryEnabled = d.battery !== false;
  islandEl.classList.toggle('no-bat', !batteryEnabled);
  renderToggles(d);
});

el.gearBtn.addEventListener('click', (e) => { e.stopPropagation(); setView('settings'); });

document.querySelectorAll('.toggle').forEach((t) => {
  t.addEventListener('click', (e) => {
    e.stopPropagation();
    const key = t.dataset.key;
    const next = !t.classList.contains('on');
    t.classList.toggle('on', next);
    api.configSet(key, next);
  });
});

api.onDiscord((d) => {
  state.discord = d;
  applyDiscord();
  ensureValidView();
});

function initBattery() {
  if (!navigator.getBattery) {
    el.batVal.textContent = '--';
    return;
  }
  navigator.getBattery().then((battery) => {
    const update = () => {
      const pct = Math.round(battery.level * 100);
      el.batVal.textContent = pct + '%';
      el.batFill.style.width = pct + '%';
      if (batteryEnabled && !battery.charging && pct <= 20 && !battLow) { battLow = true; peekAlert('🪫', 'Низкий заряд ' + pct + '%'); }
      else if (battery.charging || pct > 25) { battLow = false; }
    };
    battery.addEventListener('levelchange', update);
    battery.addEventListener('chargingchange', update);
    update();
  }).catch(() => { el.batVal.textContent = '--'; });
}

function formatDate(date) {
  const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(date);
  const rest = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date);
  const clean = weekday.replace('.', '');
  return clean.charAt(0).toUpperCase() + clean.slice(1) + ', ' + rest;
}

function tickClock() {
  const date = new Date();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const time = hh + ':' + mm;
  el.cTime.textContent = time;
  el.sTime.textContent = time;
  el.sDate.textContent = formatDate(date);
}

let rafId = null;

function paintScrub() {
  let now = 0;
  if (state.media && mediaBase.dur > 0) {
    now = mediaBase.pos + (mediaBase.playing ? performance.now() - mediaBase.at : 0);
    const pct = Math.max(0, Math.min(100, (now / mediaBase.dur) * 100));
    el.mFill.style.width = pct + '%';
  } else {
    el.mFill.style.width = '0%';
  }
  let text = '';
  if (currentLyrics && currentLyrics.length) {
    for (let i = 0; i < currentLyrics.length; i += 1) {
      if (currentLyrics[i].t <= now) text = currentLyrics[i].text;
      else break;
    }
  }
  if (text !== lastLyricText) {
    lastLyricText = text;
    el.mLyric.textContent = text;
  }
}

function frame() {
  paintScrub();
  rafId = requestAnimationFrame(frame);
}

function updateScrubLoop() {
  const animate = view === 'media' && state.media && state.media.playing && mediaBase.dur > 0;
  if (animate) {
    if (rafId === null) rafId = requestAnimationFrame(frame);
  } else {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    paintScrub();
  }
}

setView('compact');
applyMedia();
applyVolume();
applyVolumeHud();
applyGpu();
applyDiscord();
updateScrubLoop();
initBattery();
tickClock();
setInterval(tickClock, 1000);
