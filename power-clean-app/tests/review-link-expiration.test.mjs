// Regression coverage for the seven-day photo links in Google review requests.
//
// Real code under test: the prepareReviewRequest server action and the installed
// Supabase storage client. Synthetic: the database rows, the signing secret, the
// clock, and an in-memory storage server. No network, credentials or live data.
//
// The app only chooses the lifetime; Supabase Storage enforces it. The in-memory
// server follows the rules in supabase/storage (signJWT, verifySignedUrlJWT and
// jose's jwtVerify): exp = issue time + expiresIn in whole seconds, and a token is
// refused once exp <= now. These tests do not exercise the hosted service itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {createClient} from '@supabase/supabase-js';

const ORIGIN = 'https://storage.example.test';
const BUCKET = 'power-clean-job-photos';
const SECRET = 'synthetic-signing-secret';
const ISSUED = Date.parse('2026-01-15T12:00:00.000Z');
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
const EXPIRES = ISSUED + SEVEN_DAYS_SECONDS * 1000;

const BUSINESS = '00000000-0000-4000-8000-000000000001';
const JOB = '00000000-0000-4000-8000-000000000002';
const CUSTOMER = '00000000-0000-4000-8000-000000000003';
const PHOTOS = ['before', 'after'].map((phase, i) => ({
  id: `00000000-0000-4000-8000-00000000001${i}`,
  job_id: JOB,
  business_id: BUSINESS,
  phase,
  storage_path: `${BUSINESS}/${JOB}/${phase}.jpg`,
}));
const TABLES = {
  business_members: [{user_id: 'test-user', business_id: BUSINESS, role: 'staff'}],
  jobs: [{id: JOB, business_id: BUSINESS, customer_id: CUSTOMER, status: 'completed', notes: '', deleted_at: null}],
  customers: [{id: CUSTOMER, business_id: BUSINESS, name: 'Disposable Test', email: 'disposable@example.test', phone: '352-555-0100'}],
  job_photos: PHOTOS,
};

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString());
const hmac = (input, secret) => createHmac('sha256', secret).update(input).digest('base64url');
const nowSeconds = () => Math.floor(Date.now() / 1000);
function sign(payload, {secret = SECRET, alg = 'HS256'} = {}) {
  const input = `${encode({alg})}.${encode(payload)}`;
  return `${input}.${alg === 'none' ? '' : hmac(input, secret)}`;
}
function tokenIsValid(token, objectPath) {
  try {
    const [header, payload, signature] = token.split('.');
    const claims = decode(payload);
    return decode(header).alg === 'HS256'
      && signature === hmac(`${header}.${payload}`, SECRET)
      && claims.exp > nowSeconds()
      && claims.scope === 'download'
      && claims.url === objectPath;
  } catch {
    return false;
  }
}

function storageServer() {
  const signRequests = [];
  const json = (status, body) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
  async function fetch(input, init = {}) {
    const url = new URL(input);
    assert.equal(url.origin, ORIGIN, 'tests must never leave the synthetic storage server');
    if (init.method === 'POST' && url.pathname === `/storage/v1/object/sign/${BUCKET}`) {
      const body = JSON.parse(init.body);
      signRequests.push(body);
      return json(200, body.paths.map(path => {
        const objectPath = `${BUCKET}/${path}`;
        const token = sign({url: objectPath, scope: 'download', iat: nowSeconds(), exp: nowSeconds() + body.expiresIn});
        return {error: null, path, signedURL: `/object/sign/${objectPath}?token=${token}`};
      }));
    }
    const prefix = '/storage/v1/object/sign/';
    if ((init.method ?? 'GET') === 'GET' && url.pathname.startsWith(prefix)) {
      const objectPath = decodeURIComponent(url.pathname.slice(prefix.length));
      const allowed = tokenIsValid(url.searchParams.get('token') ?? '', objectPath);
      return allowed ? new Response(`synthetic image ${objectPath}`) : json(400, {error: 'InvalidJWT'});
    }
    throw new Error(`Unexpected request: ${init.method ?? 'GET'} ${url.pathname}`);
  }
  return {fetch, signRequests};
}

function table(name) {
  let rows = TABLES[name];
  const query = {
    select: () => query,
    limit: () => query,
    eq: (column, value) => { rows = rows.filter(row => row[column] === value); return query; },
    is: (column, value) => { rows = rows.filter(row => (row[column] ?? null) === value); return query; },
    in: (column, values) => { rows = rows.filter(row => values.includes(row[column])); return query; },
    maybeSingle: async () => ({data: rows[0] ?? null, error: null}),
    then: (resolve, reject) => Promise.resolve({data: rows, error: null}).then(resolve, reject),
  };
  return query;
}

const source = readFileSync(new URL('../app/jobs/[id]/review/actions.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText;

// Freezes the clock at ISSUED, then prepares a request with both synthetic photos.
async function prepare(t) {
  t.mock.timers.enable({apis: ['Date'], now: ISSUED});
  const server = storageServer();
  const {storage} = createClient(ORIGIN, 'synthetic-anon-key', {
    auth: {persistSession: false, autoRefreshToken: false},
    global: {fetch: server.fetch},
  });
  const supabase = {auth: {getUser: async () => ({data: {user: {id: 'test-user'}}})}, from: table, storage};
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    Date,
    require(name) {
      if (name === '@/lib/supabase/server') return {createClient: async () => supabase};
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  const request = await exports.prepareReviewRequest(JOB, PHOTOS.map(photo => photo.id));
  assert.equal(request.error, undefined);
  assert.equal(request.photos.length, PHOTOS.length);
  const open = async url => (await server.fetch(url)).status;
  return {request, server, open};
}

test('review photo links are issued for exactly seven days, as the customer message states', async t => {
  const {request, server} = await prepare(t);
  assert.deepEqual(server.signRequests, [{expiresIn: SEVEN_DAYS_SECONDS, paths: PHOTOS.map(photo => photo.storage_path)}]);
  assert.match(request.message, /expire in 7 days/);
  for (const [i, photo] of request.photos.entries()) {
    const url = new URL(photo.url);
    const claims = decode(url.searchParams.get('token').split('.')[1]);
    assert.equal(claims.exp * 1000, EXPIRES);
    assert.equal(claims.url, `${BUCKET}/${PHOTOS[i].storage_path}`);
    assert.ok(request.message.includes(`${PHOTOS[i].phase} photo: ${photo.url}`));
  }
});

test('review photo links open from issue until just before expiration', async t => {
  const {request, open} = await prepare(t);
  for (const time of [ISSUED, EXPIRES - 1000, EXPIRES - 1]) {
    t.mock.timers.setTime(time);
    for (const photo of request.photos) assert.equal(await open(photo.url), 200, new Date(time).toISOString());
  }
});

test('review photo links are denied at and after expiration', async t => {
  const {request, open} = await prepare(t);
  for (const time of [EXPIRES, EXPIRES + 1, EXPIRES + 1000, EXPIRES + 86400000]) {
    t.mock.timers.setTime(time);
    for (const photo of request.photos) assert.equal(await open(photo.url), 400, new Date(time).toISOString());
  }
});

test('review photo links reject invalid tokens while the genuine link is still valid', async t => {
  const {request, open} = await prepare(t);
  const [first, second] = request.photos.map(photo => new URL(photo.url));
  const genuine = first.searchParams.get('token');
  const [header, payload, signature] = genuine.split('.');
  const claims = decode(payload);
  const invalid = {
    missing: null,
    empty: '',
    malformed: 'not-a-token',
    'missing signature': `${header}.${payload}`,
    'extended expiration with the old signature': `${header}.${encode({...claims, exp: claims.exp + 86400})}.${signature}`,
    'signed with another secret': sign(claims, {secret: 'wrong-secret'}),
    unsigned: sign(claims, {alg: 'none'}),
    'issued for another photo': second.searchParams.get('token'),
    'issued for uploads': sign({...claims, scope: 'upload'}),
  };
  assert.equal(await open(first), 200);
  for (const [name, token] of Object.entries(invalid)) {
    const url = new URL(first);
    if (token === null) url.searchParams.delete('token');
    else url.searchParams.set('token', token);
    assert.equal(await open(url), 400, name);
  }
});
