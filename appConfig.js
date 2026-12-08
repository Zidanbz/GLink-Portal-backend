const schema = require('./configSchema.json');

function validateAppConfig(input) {
  if (Buffer.byteLength(JSON.stringify(input) || '') > 256 * 1024) throw new Error('Konfigurasi maksimal 256 KiB.');
  function visit(value, rule, path = '') {
    if (rule === 'string') {
      if (path.startsWith('dropdowns.k3_personnel.') && path.endsWith('.telepon') && (typeof value !== 'string' || !/^\+?[0-9][0-9 ()-]{5,24}$/.test(value.trim()))) throw new Error('Nomor telepon petugas tidak valid.');
      const max = path.startsWith('dropdowns.k3_personnel.') && path.endsWith('.nama') ? 150 : /potensi_bahaya|langkah_aman/.test(path) ? 4000 : /jenis_izin|\.key$/.test(path) ? 100 : 400;
      if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error(`Teks ${path} wajib diisi, maksimal ${max} karakter.`);
      return value.trim();
    }
    if (Array.isArray(rule)) {
      if (!Array.isArray(value) || value.length > 200 || (/jenis_izin|jenis_cuti|k3_personnel/.test(path) && !value.length)) throw new Error(`Daftar ${path} tidak valid; maksimal 200 pilihan dan kategori tidak boleh kosong.`);
      const rows = value.map((item, i) => visit(item, rule[0], `${path}.${i}`));
      const keys = rows.map(item => (typeof item === 'string' ? item : item.nama || item.key || item.aktivitas).toLocaleLowerCase('id'));
      if (new Set(keys).size !== keys.length) throw new Error(`Daftar ${path} memiliki data duplikat.`);
      return rows;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Bagian ${path || 'konfigurasi'} harus berupa object.`);
    if (Object.keys(value).some(key => !Object.hasOwn(rule, key))) throw new Error(`Field tidak dikenal pada ${path || 'konfigurasi'}.`);
    const output = {};
    for (const [key, child] of Object.entries(rule)) {
      // Older settings may not have per-field labels yet. Frontend supplies defaults.
      if ((key === 'labels' && !path || path.startsWith('labels.')) && value[key] === undefined) continue;
      if (path === 'dropdowns' && key === 'k3_personnel' && value[key] === undefined) continue;
      output[key] = visit(value[key], child, path ? `${path}.${key}` : key);
    }
    return output;
  }
  return visit(input, schema);
}

function configRequest(req, res, next) {
  try { req.body = validateAppConfig(req.body); next(); }
  catch (error) { res.status(400).json({ success: false, message: error.message }); }
}
module.exports = { validateAppConfig, configRequest };
