import {authorize} from '../server/google.mjs';
const expected = [
  ['test_id', 'source', 'status', 'ack', 'scheduled_ack'],
  ['bridge-test-20261216', 'chatgpt_chat', 'CHAT_WRITE_OK', 'WAITING_FOR_WORKER', 'SCHEDULED_WRITE_OK']
];
const success = 'WORKER_WRITE_OK';
export async function probe(config, send = globalThis.fetch.bind(globalThis)) {
  const token = await authorize(config, send).catch(() => false);
  if (token === false) return 'SIGN_OR_FETCH_ERROR';
  if (!token) return 'AUTH_FAILED';
  const base = 'https://sheets.googleapis.com/v4/spreadsheets/' +
    encodeURIComponent(config.spreadsheet) + '/values/Sheet1!';
  const headers = {Authorization:'Bearer ' + token, 'Content-Type':'application/json'};
  const call = (range, options) => send(base + range, {headers, redirect:'manual', ...options});
  const read = () => call('A1:E2?valueRenderOption=FORMULA');
  const first = await read();
  if (!first.ok) return 'READ_' + first.status;
  const before = (await first.json()).values;
  const after = [expected[0], expected[1].with(3, success)];
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  if (same(before, after)) return 'ALREADY_ACKNOWLEDGED';
  if (!same(before, expected)) return 'INPUT_MISMATCH';
  const write = await call('D2?valueInputOption=RAW', {
    method:'PUT', body: JSON.stringify({values:[[success]]})
  });
  if (!write.ok) return 'WRITE_' + write.status;
  const check = await read();
  if (!check.ok) return 'RECHECK_' + check.status;
  return same((await check.json()).values, after) ? 'VERIFIED' : 'VERIFY_FAILED';
}

export default {
  async fetch(req, env) {
    const deny = () => new Response(null, {status:404});
    if (req.method !== 'POST' || new URL(req.url).pathname !== '/verify' || !env.PROBE_CONFIG) return deny();
    try {
      const config = JSON.parse(env.PROBE_CONFIG);
      if (!config.secret || req.headers.get('Authorization') !== 'Bearer ' + config.secret) return deny();
      const result = await probe(config);
      return Response.json({result}, {headers:{'Cache-Control':'no-store'}});
    } catch {
      return Response.json({result:'PROBE_ERROR'}, {status:502});
    }
  }
};
