// Run on the computer hosting OBS. The local v5 password never leaves it.
const WS = require('ws');
const { createHash, randomUUID } = require('node:crypto');
const { FLOW_SERVER, FLOW_OBS_TOKEN, OBS_PASSWORD = '' } = process.env;
if (!FLOW_OBS_TOKEN || !/^https:\/\/[\w.-]+(:\d+)?\/?$/.test(FLOW_SERVER))
  throw Error('Set FLOW_SERVER and FLOW_OBS_TOKEN');
const digest = (s) => createHash('sha256').update(s).digest('base64');
function connect() {
  const obs = new WS('ws://127.0.0.1:4455', { handshakeTimeout: 6000 });
  let cloud,
    stopped = false;
  const replies = new Map();
  function stop() {
    if (stopped) return;
    stopped = true;
    cloud?.terminate();
    obs.terminate();
    for (const done of replies.values()) done(null);
    setTimeout(connect, 5000);
  }
  obs.on('error', stop).on('close', stop);
  const send = (op, d) => obs.send(JSON.stringify({ op, d }));
  function call(requestType, requestData) {
    return new Promise((resolve, reject) => {
      const requestId = randomUUID();
      const timer = setTimeout(() => done(null), 3500);
      function done(reply) {
        clearTimeout(timer);
        replies.delete(requestId);
        if (reply?.requestStatus?.result) resolve(reply.responseData);
        else reject(Error('OBS rejected request'));
      }
      replies.set(requestId, done);
      send(6, { requestType, requestId, requestData });
    });
  }
  async function command(a) {
    const inputName = a.source,
      sceneName = a.scene;
    switch (a.type) {
      case 'scene':
        return call('SetCurrentProgramScene', { sceneName });
      case 'source': {
        const { sceneItemId } = await call('GetSceneItemId', { sceneName, sourceName: inputName });
        return call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: a.on });
      }
      case 'filter':
        return call('SetSourceFilterEnabled', {
          sourceName: inputName,
          filterName: a.filter,
          filterEnabled: a.on,
        });
      case 'mute':
        return call('SetInputMute', { inputName, inputMuted: a.on });
      case 'volume':
        return call('SetInputVolume', { inputName, inputVolumeMul: a.volume / 100 });
      case 'obsText':
        return call('SetInputSettings', { inputName, inputSettings: { text: a.text }, overlay: true });
      case 'hotkey':return call('TriggerHotkeyByName',{hotkeyName:a.name});
      case 'saveReplay':return call('SaveReplayBuffer',{});
      case 'record':
        return call(a.on ? 'StartRecord' : 'StopRecord', {});
      default:
        throw Error('Unknown action');
    }
  }
  obs.on('message', (buf) => {
    const { op, d } = JSON.parse(buf);
    if (op === 0) {
      const auth = d.authentication;
      send(1, {
        rpcVersion: 1,
        eventSubscriptions: 68,
        authentication: auth ? digest(digest(OBS_PASSWORD + auth.salt) + auth.challenge) : undefined,
      });
    } else if (op === 2) {
      cloud = new WS(FLOW_SERVER.replace(/^https/, 'wss').replace(/\/$/, '') + '/ws-flow-obs', {
        headers: { Authorization: 'Bearer ' + FLOW_OBS_TOKEN },
        handshakeTimeout: 6000,
      });
      cloud
        .on('error', stop)
        .on('close', stop)
        .on('message', async (data) => {
          const { id, action } = JSON.parse(data);
          let ok = false;
          try {
            await command(action);
            ok = true;
          } catch {}
          if (cloud.readyState === 1) cloud.send(JSON.stringify({ reply: id, ok }));
        });
    } else if (op === 7) replies.get(d.requestId)?.(d);
    else if (op === 5 && cloud?.readyState === 1) {
      const scene = d.eventType === 'CurrentProgramSceneChanged';
      if (scene || ['StreamStateChanged', 'RecordStateChanged'].includes(d.eventType))
        cloud.send(
          JSON.stringify({
            id: randomUUID(),
            type: scene ? 'scene' : 'obs',
            value: scene ? d.eventData.sceneName : d.eventType + ':' + d.eventData.outputState,
          }),
        );
    }
  });
}
connect();
