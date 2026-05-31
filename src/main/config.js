const fs = require('fs');
const path = require('path');
const { app } = require('electron');

function configDir() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  if (app.isPackaged) return path.dirname(app.getPath('exe'));
  return path.join(__dirname, '..', '..');
}

function loadConfig() {
  const candidates = [
    path.join(configDir(), 'config.json'),
    path.join(app.getPath('userData'), 'config.json')
  ];
  for (const file of candidates) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {}
  }
  return {};
}

function setConfig(key, value) {
  const cfg = loadConfig();
  cfg[key] = value;
  try {
    fs.writeFileSync(path.join(configDir(), 'config.json'), JSON.stringify(cfg, null, 2));
  } catch (e) {
    try { fs.writeFileSync(path.join(app.getPath('userData'), 'config.json'), JSON.stringify(cfg, null, 2)); } catch (e2) {}
  }
  return cfg;
}

module.exports = { loadConfig, setConfig };
