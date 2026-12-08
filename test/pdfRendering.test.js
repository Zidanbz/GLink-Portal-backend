const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadPdfContent } = require('../pdfSafety');

test('renderer menunggu DOM dan decode gambar, tanpa networkidle yang dapat macet', async () => {
  let options;
  let decoded = false;
  const page = {
    async setContent(html, config) { assert.equal(html, '<html>fixture</html>'); options = config; },
    async evaluate(fn) {
      const previous = global.document;
      global.document = { fonts: { ready: Promise.resolve() }, images: [{ async decode() { decoded = true; } }] };
      try { await fn(); } finally { if (previous === undefined) delete global.document; else global.document = previous; }
    },
  };
  await loadPdfContent(page, '<html>fixture</html>');
  assert.equal(options.waitUntil, 'domcontentloaded');
  assert.equal(decoded, true);
  page.evaluate = async () => { throw new Error('Gambar tidak valid'); };
  await assert.rejects(loadPdfContent(page, '<html>fixture</html>'), /Gambar tidak valid/);
});

test('PDF izin gagal tidak menyimpan pengajuan dan membersihkan lampiran baru', async () => {
  const dependencies = ['../repositories', '../attachments', '../pdfGenerator'];
  const previous = new Map(dependencies.map(name => { const key = require.resolve(name); return [key, require.cache[key]]; }));
  const calls = [];
  const install = (name, exports) => { const id = require.resolve(name); require.cache[id] = { id, filename: id, loaded: true, exports }; };
  install('../repositories', { provider: 'firebase', nextIzinNumber: async () => 'IZN/2026/11/999', insert: async () => { calls.push('insert'); return { insertId: 99 }; } });
  install('../attachments', { save: async () => '/uploads/lampiran-test.png', remove: async () => calls.push('remove') });
  let fail = true;
  install('../pdfGenerator', { generateHtmlTemplate: () => '', generatePdfFromData: async () => {
    calls.push('render'); if (fail) throw new Error('Fixture render failure'); return Buffer.from('%PDF-test');
  } });
  const oldSecret = process.env.BACKEND_API_SECRET;
  process.env.BACKEND_API_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  let server;
  try {
    const app = require('../server');
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const send = async () => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ nama: 'Fixture', jabatan: 'QA', jenis_izin: 'Izin Sakit', alasan: 'Fixture', tanggal_mulai: '2026-11-17', tanggal_selesai: '2026-11-17', masuk_kembali_tanggal: '2026-11-18' })) form.set(key, value);
      form.set('surat_dokter', new Blob(['fixture'], { type: 'image/png' }), 'fixture.png');
      return fetch(`http://127.0.0.1:${server.address().port}/api/generate-pdf`, { method: 'POST', headers: { 'x-glink-secret': process.env.BACKEND_API_SECRET }, body: form });
    };
    assert.equal((await send()).status, 500);
    assert.deepEqual(calls, ['render', 'remove']);
    calls.length = 0; fail = false;
    const response = await send();
    assert.equal(response.status, 200);
    assert.deepEqual(calls, ['render', 'insert']);
    assert.equal(response.headers.get('x-submission-id'), '99');
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    for (const [key, value] of previous) { if (value) require.cache[key] = value; else delete require.cache[key]; }
    delete require.cache[require.resolve('../server')];
    if (oldSecret === undefined) delete process.env.BACKEND_API_SECRET; else process.env.BACKEND_API_SECRET = oldSecret;
  }
});
