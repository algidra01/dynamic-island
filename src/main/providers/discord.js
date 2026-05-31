const net = require('net');
const https = require('https');
const fs = require('fs');
const path = require('path');

const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };
const SCOPES = ['rpc', 'rpc.voice.read'];
const REDIRECT_URI = 'http://localhost';
const VOICE_EVENTS = [
  'VOICE_STATE_CREATE',
  'VOICE_STATE_UPDATE',
  'VOICE_STATE_DELETE',
  'SPEAKING_START',
  'SPEAKING_STOP'
];

function pipePath(index) {
  return '\\\\?\\pipe\\discord-ipc-' + index;
}

function avatarUrl(user) {
  if (!user) return null;
  if (user.avatar) {
    return 'https://cdn.discordapp.com/avatars/' + user.id + '/' + user.avatar + '.png?size=64';
  }
  let index = 0;
  try {
    if (user.discriminator && user.discriminator !== '0') index = parseInt(user.discriminator, 10) % 5;
    else index = Number((BigInt(user.id) >> 22n) % 6n);
  } catch (e) {
    index = 0;
  }
  return 'https://cdn.discordapp.com/embed/avatars/' + index + '.png';
}

function encode(op, payload) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(data.length, 4);
  return Buffer.concat([head, data]);
}

function startDiscord(config, userDataDir, onStatus) {
  const clientId = String(config.clientId || '');
  const clientSecret = String(config.clientSecret || '');
  if (!clientId) return { stop() {} };

  const tokenFile = path.join(userDataDir, 'discord-token.json');
  const debug = !!process.env.ISLAND_DEBUG;
  const logFile = path.join(userDataDir, 'discord-debug.log');
  function logD(msg) {
    if (!debug) return;
    try { fs.appendFileSync(logFile, msg + '\n'); } catch (e) {}
  }
  let socket = null;
  let recvBuffer = Buffer.alloc(0);
  let retryTimer = null;
  let stopped = false;
  let counter = 0;
  let me = null;
  let channelId = null;
  let channelName = null;
  let participants = new Map();
  const speaking = new Set();
  let self = { mute: false, deaf: false };

  function readToken() {
    try { return JSON.parse(fs.readFileSync(tokenFile, 'utf8')); } catch (e) { return null; }
  }
  function writeToken(token) {
    try { fs.writeFileSync(tokenFile, JSON.stringify(token)); } catch (e) {}
  }
  function dropToken() {
    try { fs.unlinkSync(tokenFile); } catch (e) {}
  }

  function send(op, payload) {
    if (socket && !socket.destroyed) socket.write(encode(op, payload));
  }
  function frame(command, args, evt) {
    counter += 1;
    const payload = { cmd: command, nonce: command + ':' + counter, args: args || {} };
    if (evt) payload.evt = evt;
    send(OP.FRAME, payload);
  }
  function subscribe(evt, args) {
    counter += 1;
    send(OP.FRAME, { cmd: 'SUBSCRIBE', evt, args: args || {}, nonce: 'sub:' + counter });
  }
  function unsubscribe(evt, args) {
    counter += 1;
    send(OP.FRAME, { cmd: 'UNSUBSCRIBE', evt, args: args || {}, nonce: 'unsub:' + counter });
  }

  function emit() {
    const inCall = !!channelId;
    logD('emit inCall=' + inCall + ' channel=' + channelName + ' participants=' + participants.size);
    let speakingName = null;
    const list = [];
    participants.forEach((p, id) => {
      const sp = speaking.has(id);
      if (sp && (!me || id !== me.id) && !speakingName) speakingName = p.name;
      list.push({ name: p.name, avatar: p.avatar, speaking: sp, self: !!(me && id === me.id) });
    });
    onStatus({
      inCall,
      channel: channelName,
      count: participants.size,
      speaking: speaking.size > 0,
      speakingName,
      selfMute: self.mute,
      selfDeaf: self.deaf,
      participants: list.slice(0, 6)
    });
  }

  function setVoiceChannel(data) {
    if (!data) {
      if (channelId) unsubscribeVoice(channelId);
      channelId = null;
      channelName = null;
      participants = new Map();
      speaking.clear();
      emit();
      return;
    }
    if (channelId && channelId !== data.id) unsubscribeVoice(channelId);
    channelId = data.id;
    channelName = data.name || 'Голосовой канал';
    participants = new Map();
    speaking.clear();
    (data.voice_states || []).forEach((vs) => upsertParticipant(vs));
    subscribeVoice(channelId);
    emit();
  }

  function upsertParticipant(vs) {
    if (!vs || !vs.user) return;
    const vstate = vs.voice_state || {};
    participants.set(vs.user.id, {
      name: vs.nick || vs.user.username,
      mute: !!(vstate.mute || vstate.self_mute),
      avatar: avatarUrl(vs.user)
    });
    if (me && vs.user.id === me.id) {
      self = {
        mute: !!(vstate.mute || vstate.self_mute),
        deaf: !!(vstate.deaf || vstate.self_deaf)
      };
    }
  }

  function subscribeVoice(id) {
    VOICE_EVENTS.forEach((evt) => subscribe(evt, { channel_id: id }));
  }
  function unsubscribeVoice(id) {
    VOICE_EVENTS.forEach((evt) => unsubscribe(evt, { channel_id: id }));
  }

  function authenticate() {
    const token = readToken();
    if (token && token.access_token) { logD('authenticate via cached token'); frame('AUTHENTICATE', { access_token: token.access_token }); }
    else { logD('no token, sending AUTHORIZE'); frame('AUTHORIZE', { client_id: clientId, scopes: SCOPES, redirect_uri: REDIRECT_URI }); }
  }

  function exchangeCode(code) {
    if (!clientSecret) return;
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI
    }).toString();
    const request = https.request({
      hostname: 'discord.com',
      path: '/api/oauth2/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body)
      }
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        try {
          const json = JSON.parse(raw);
          logD('token exchange status=' + res.statusCode + ' error=' + (json.error || 'none') + ' desc=' + (json.error_description || '') + ' hasToken=' + !!json.access_token);
          if (json.access_token) {
            writeToken(json);
            frame('AUTHENTICATE', { access_token: json.access_token });
          }
        } catch (e) {
          logD('token exchange parse fail status=' + res.statusCode + ' body=' + raw.slice(0, 200));
        }
      });
    });
    request.on('error', () => {});
    request.write(body);
    request.end();
  }

  function handle(op, msg) {
    logD('recv op=' + op + ' cmd=' + msg.cmd + ' evt=' + msg.evt);
    if (op === OP.PING) { send(OP.PONG, msg); return; }
    if (msg.evt === 'ERROR') {
      logD('ERROR data=' + JSON.stringify(msg.data));
      if (msg.cmd === 'AUTHENTICATE') { dropToken(); frame('AUTHORIZE', { client_id: clientId, scopes: SCOPES, redirect_uri: REDIRECT_URI }); }
      return;
    }
    if (msg.cmd === 'DISPATCH' && msg.evt === 'READY') { authenticate(); return; }
    if (msg.cmd === 'AUTHORIZE') { if (msg.data && msg.data.code) exchangeCode(msg.data.code); return; }
    if (msg.cmd === 'AUTHENTICATE') {
      if (msg.data && msg.data.user) me = msg.data.user;
      subscribe('VOICE_CHANNEL_SELECT');
      frame('GET_SELECTED_VOICE_CHANNEL');
      return;
    }
    if (msg.cmd === 'GET_SELECTED_VOICE_CHANNEL') { setVoiceChannel(msg.data); return; }
    if (msg.evt === 'VOICE_CHANNEL_SELECT') { frame('GET_SELECTED_VOICE_CHANNEL'); return; }
    if (msg.evt === 'SPEAKING_START' && msg.data) { speaking.add(msg.data.user_id); emit(); return; }
    if (msg.evt === 'SPEAKING_STOP' && msg.data) { speaking.delete(msg.data.user_id); emit(); return; }
    if ((msg.evt === 'VOICE_STATE_CREATE' || msg.evt === 'VOICE_STATE_UPDATE') && msg.data) {
      upsertParticipant({ user: msg.data.user, nick: msg.data.nick, voice_state: msg.data.voice_state });
      emit();
      return;
    }
    if (msg.evt === 'VOICE_STATE_DELETE' && msg.data && msg.data.user) {
      participants.delete(msg.data.user.id);
      emit();
    }
  }

  function bind(s) {
    s.on('data', (chunk) => {
      recvBuffer = Buffer.concat([recvBuffer, chunk]);
      while (recvBuffer.length >= 8) {
        const op = recvBuffer.readInt32LE(0);
        const len = recvBuffer.readInt32LE(4);
        if (recvBuffer.length < 8 + len) break;
        const body = recvBuffer.slice(8, 8 + len);
        recvBuffer = recvBuffer.slice(8 + len);
        let msg = null;
        try { msg = JSON.parse(body.toString('utf8')); } catch (e) {}
        if (msg) handle(op, msg);
      }
    });
    s.on('close', () => { socket = null; channelId = null; channelName = null; scheduleRetry(); });
    s.on('error', () => {});
  }

  function tryPipe(index) {
    if (stopped) return;
    if (index > 9) { scheduleRetry(); return; }
    const s = net.connect(pipePath(index));
    s.once('connect', () => {
      logD('connected to pipe ' + index);
      socket = s;
      recvBuffer = Buffer.alloc(0);
      bind(s);
      send(OP.HANDSHAKE, { v: 1, client_id: clientId });
    });
    s.once('error', () => { s.destroy(); tryPipe(index + 1); });
  }

  function scheduleRetry() {
    if (stopped || retryTimer) return;
    retryTimer = setTimeout(() => { retryTimer = null; tryPipe(0); }, 5000);
  }

  function setVoice(args) {
    counter += 1;
    send(OP.FRAME, { cmd: 'SET_VOICE_SETTINGS', args, nonce: 'voice:' + counter });
  }

  tryPipe(0);

  return {
    stop() {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (socket) { try { socket.destroy(); } catch (e) {} }
    },
    toggleMute() {
      self.mute = !self.mute;
      setVoice({ mute: self.mute });
      emit();
    },
    toggleDeaf() {
      self.deaf = !self.deaf;
      setVoice({ deaf: self.deaf });
      emit();
    }
  };
}

module.exports = { startDiscord };
