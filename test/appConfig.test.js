const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const schema = require('../configSchema.json');
const { validateAppConfig } = require('../appConfig');

function fixture(rule = schema, key = '') {
  if (rule === 'string') return key === 'telepon' ? '081234567890' : key || 'Contoh';
  if (Array.isArray(rule)) return [fixture(rule[0], key)];
  return Object.fromEntries(Object.entries(rule).map(([name, child]) => [name, fixture(child, name)]));
}

test('konfigurasi menerima label bertingkat dan dropdown baru, menolak payload rusak/duplikat', () => {
  const config = fixture();
  config.headers.izin.document_title = '  Formulir Baru  ';
  config.dropdowns.jenis_izin.push('Izin keperluan keluarga');
  assert.equal(validateAppConfig(config).headers.izin.document_title, 'Formulir Baru');
  assert.equal(validateAppConfig(config).dropdowns.jenis_izin.length, 2);
  const legacy = structuredClone(config); delete legacy.labels;
  delete legacy.dropdowns.k3_personnel;
  assert.ok(validateAppConfig(legacy));
  for (const change of [
    x => { x.dropdowns.k3_personnel.hse = []; },
    x => { x.dropdowns.k3_personnel.koordinator[0].telepon = 'nomor tidak valid'; },
    x => { x.dropdowns.k3_personnel.pengawas.push({ ...x.dropdowns.k3_personnel.pengawas[0] }); },
    x => { x.dropdowns.jenis_cuti = []; },
    x => { x.dropdowns.jenis_izin.push('JENIS_IZIN'); },
    x => { x.headers.izin.document_title = ''; },
    x => { x.labels.izin.nama = {}; },
    x => { x.dropdowns.jenis_izin = ['x'.repeat(101)]; },
    x => { x.headers.unexpected = 'value'; },
    x => { x.dropdowns.jenis_izin = Array(201).fill('x'); },
  ]) {
    const invalid = structuredClone(config); change(invalid);
    assert.throws(() => validateAppConfig(invalid));
  }
});

test('API konfigurasi mewajibkan admin, menyimpan lintas request dan melaporkan kegagalan storage', async () => {
  const key = require.resolve('../repositories');
  const previous = require.cache[key];
  const names = ['BACKEND_API_SECRET', 'ADMIN_USERNAME', 'ADMIN_PASSWORD'];
  const oldEnv = Object.fromEntries(names.map(name => [name, process.env[name]]));
  let saved = null;
  let failWrite = false;
  let failRead = false;
  require.cache[key] = { id: key, filename: key, loaded: true, exports: {
    provider: 'mysql',
    async getConfig() { if (failRead) throw new Error('Fixture read failure'); return saved; },
    async saveConfig(data) { if (failWrite) throw new Error('Fixture write failure'); saved = structuredClone(data); },
  } };
  process.env.BACKEND_API_SECRET = randomBytes(32).toString('hex');
  process.env.ADMIN_USERNAME = 'admin-test';
  process.env.ADMIN_PASSWORD = randomBytes(32).toString('hex');
  let server;
  try {
    delete require.cache[require.resolve('../server')];
    const app = require('../server');
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const url = `http://127.0.0.1:${server.address().port}/api/config`;
    const headers = { 'content-type': 'application/json', 'x-glink-secret': process.env.BACKEND_API_SECRET };
    const send = (body, auth) => fetch(url, { method: 'POST', headers: { ...headers, ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify(body) });
    assert.equal((await send(fixture())).status, 401);
    assert.equal(saved, null);
    const auth = 'Basic ' + Buffer.from(`${process.env.ADMIN_USERNAME}:${process.env.ADMIN_PASSWORD}`).toString('base64');
    assert.equal((await send({ headers: 'bad' }, auth)).status, 400);
    const config = fixture();
    config.labels.izin.nama = 'Nama sesuai identitas';
    const response = await send(config, auth);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).success, true);
    assert.deepEqual((await (await fetch(url, { headers })).json()).config, config);
    failWrite = true;
    const failed = await send(config, auth);
    assert.equal(failed.status, 500);
    assert.equal((await failed.json()).success, false);
    failRead = true;
    assert.equal((await fetch(url, { headers })).status, 500);
    delete process.env.ADMIN_PASSWORD;
    assert.equal((await send(config, auth)).status, 503);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (previous) require.cache[key] = previous; else delete require.cache[key];
    delete require.cache[require.resolve('../server')];
    for (const name of names) { if (oldEnv[name] === undefined) delete process.env[name]; else process.env[name] = oldEnv[name]; }
  }
});

test('kategori baru tetap tampil sebagai data PDF tanpa mengubah judul dari konfigurasi formulir', () => {
  const { generateHtmlTemplate } = require('../pdfGenerator');
  const { generateCutiHtmlTemplate } = require('../pdfCutiGenerator');
  const izin = generateHtmlTemplate({ jenis_izin: 'Izin <keluarga>' });
  const cuti = generateCutiHtmlTemplate({ jenis_cuti: 'Cuti <khusus>' });
  assert.ok(izin.includes('Izin &lt;keluarga&gt;'));
  assert.ok(cuti.includes('Cuti &lt;khusus&gt;'));
  assert.ok(!izin.includes('Izin <keluarga>'));
});
