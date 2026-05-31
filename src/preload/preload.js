const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('island', {
  setIgnoreMouse: (ignore) => ipcRenderer.send('island:set-ignore-mouse', !!ignore),
  mediaControl: (action) => ipcRenderer.send('media:control', String(action)),
  setVolume: (value) => ipcRenderer.send('volume:set', Number(value)),
  muteToggle: () => ipcRenderer.send('volume:mute-toggle'),
  seek: (ms) => ipcRenderer.send('media:seek', Number(ms)),
  sendView: (view) => ipcRenderer.send('island:view', String(view)),
  moveBy: (dx, dy) => ipcRenderer.send('window:move-by', { dx, dy }),
  dragEnd: () => ipcRenderer.send('window:drag-end'),
  discordMute: () => ipcRenderer.send('discord:mute'),
  discordDeaf: () => ipcRenderer.send('discord:deaf'),
  configSet: (key, value) => ipcRenderer.send('config:set', { key, value }),
  quit: () => ipcRenderer.send('app:quit'),
  onNative: (cb) => ipcRenderer.on('data:native', (_e, d) => cb(d)),
  onArt: (cb) => ipcRenderer.on('data:art', (_e, d) => cb(d)),
  onLyrics: (cb) => ipcRenderer.on('data:lyrics', (_e, d) => cb(d)),
  onWeather: (cb) => ipcRenderer.on('data:weather', (_e, d) => cb(d)),
  onSystem: (cb) => ipcRenderer.on('data:system', (_e, d) => cb(d)),
  onGpu: (cb) => ipcRenderer.on('data:gpu', (_e, d) => cb(d)),
  onConfig: (cb) => ipcRenderer.on('data:config', (_e, d) => cb(d)),
  onDiscord: (cb) => ipcRenderer.on('data:discord', (_e, d) => cb(d))
});
