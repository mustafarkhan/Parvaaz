import http from 'node:http';

const PORT = Number(process.env.TACTICAL_PORT || 8787);

/**
 * ALPINE RAPTOR — Node.js Live Tactical Vector & Mission Telemetry Server
 * Provides REST + SSE endpoints for live mission briefings, vector injection,
 * and sortie kill/telemetry persistence (ready for multiplayer / external C2 feeds).
 */
const state = {
  sortiesLaunched: 1,
  totalSplashKills: 0,
  activeTheater: 'alpine',
  activeScenario: 'alpine_cap',
  queuedLiveVectors: [],
  recentEvents: [],
};

const sseClients = new Set();

function broadcastEvent(type, payload) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    res.write(msg);
  }
}

function sendJson(res, code, body) {
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 200, { ok: true });
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/api/status') {
    sendJson(res, 200, {
      engine: 'ALPINE RAPTOR C2 NODE BACKEND',
      status: 'ONLINE',
      ...state,
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ status: 'C2_DATALINK_ACTIVE' })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (req.method === 'POST' && (url.pathname === '/api/telemetry' || url.pathname === '/api/inject-vector')) {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        const body = raw ? JSON.parse(raw) : {};
        if (url.pathname === '/api/telemetry') {
          if (typeof body.kills === 'number') state.totalSplashKills = Math.max(state.totalSplashKills, body.kills);
          if (body.theater) state.activeTheater = body.theater;
          if (body.event) {
            state.recentEvents.unshift({ ts: Date.now(), event: body.event });
            state.recentEvents = state.recentEvents.slice(0, 20);
          }
          sendJson(res, 200, { ok: true, state });
        } else {
          const vec = {
            callsign: body.callsign || `VIPER-BOGEY-${Math.floor(Math.random() * 90 + 10)}`,
            typeLabel: body.typeLabel || 'SU-57 FELON',
            faction: body.faction || 'hostile',
            kind: body.kind || 'fighter',
            bearingDeg: Number(body.bearingDeg ?? 0),
            rangeM: Number(body.rangeM ?? 8500),
            altitudeM: Number(body.altitudeM ?? 2400),
          };
          broadcastEvent('inject_vector', vec);
          sendJson(res, 200, { ok: true, injected: vec });
        }
      } catch (err) {
        sendJson(res, 400, { ok: false, error: String(err) });
      }
    });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[ALPINE RAPTOR C2] Node.js Tactical Datalink listening on http://127.0.0.1:${PORT}`);
});
