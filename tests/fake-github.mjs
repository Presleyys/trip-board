// A stand-in for the few parts of GitHub that sync uses. Nothing goes online.
import { createHash } from 'node:crypto';
export function fakeGitHub(options = {}) {
  const hub = { private: true, fail: null, readOnly: false, bigAfter: Infinity, beforeWrite: null, token: 'test-key', uploads: 0, log: [], files: new Map(), ...options };
  hub.handle = async (method, path, auth, body) => {
    hub.log.push(`${method} ${path}`);
    if (hub.fail) return [hub.fail, {}];
    if (auth !== `Bearer ${hub.token}`) return [401, {}];
    if (/^\/repos\/[^/]+\/[^/]+$/.test(path)) return [200, { private: hub.private }];
    const blob = /\/git\/blobs\/(.+)$/.exec(path), name = /\/contents\/(.+)$/.exec(path)?.[1];
    const b64 = t => Buffer.from(t).toString('base64').replace(/(.{60})/g, '$1\n');
    if (blob) { const f = [...hub.files.values()].find(x => x.sha === blob[1]); return f ? [200, { sha: f.sha, encoding: 'base64', content: b64(f.text) }] : [404, {}]; }
    const file = hub.files.get(name);
    if (method === 'GET') return !file ? [404, {}] : file.text.length > hub.bigAfter ? [200, { sha: file.sha, encoding: 'none', content: '' }] : [200, { sha: file.sha, encoding: 'base64', content: b64(file.text) }];
    if (hub.readOnly) return [403, {}];
    await hub.beforeWrite?.();
    const now = hub.files.get(name), sent = JSON.parse(body);
    if (now && !sent.sha) return [422, {}];
    if ((now?.sha ?? undefined) !== sent.sha) return [409, {}];
    const text = Buffer.from(sent.content, 'base64').toString();
    hub.files.set(name, { text, sha: createHash('sha1').update(text).digest('hex') }); hub.uploads++;
    return [now ? 200 : 201, {}];
  };
  hub.fetch = async (url, init = {}) => {
    if (hub.fail === 0) throw new TypeError('offline');
    const [status, json] = await hub.handle(init.method ?? 'GET', new URL(url).pathname, init.headers.Authorization, init.body);
    return new Response(JSON.stringify(json), { status });
  };
  return hub;
}
