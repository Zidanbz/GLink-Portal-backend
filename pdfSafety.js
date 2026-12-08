function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function safeTemplateData(input) {
  function sanitize(value, key = '') {
    if (value instanceof Date) return value;
    if (Array.isArray(value)) return value.map(item => sanitize(item));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, sanitize(item, name)]));
    if (typeof value !== 'string') return value;
    if (key.includes('tanda_tangan') || key === 'paraf_hrd' || key === 'surat_dokter_base64') {
      return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '';
    }
    if (key === 'anggaran_items' || key === 'itinerary_items') {
      try { const items = JSON.parse(value); return Array.isArray(items) ? sanitize(items) : []; }
      catch { return []; }
    }
    return escapeHtml(value);
  }
  return sanitize(input);
}
async function securePage(page) {
  await page.setJavaScriptEnabled(false);
  await page.setRequestInterception(true);
  // All logos and signatures are embedded. Block remote resources and local files
  // to prevent a submitted document from reaching cloud metadata/internal URLs.
  page.on('request', request => {
    if (request.url().startsWith('data:') || request.url() === 'about:blank') request.continue();
    else request.abort();
  });
}
async function loadPdfContent(page, html) {
  // setContent(networkidle0) can stall on intercepted embedded images in cloud
  // Chromium. Wait for the DOM, then the exact local resources needed for print.
  await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 30000 });
  let timer;
  try {
    await Promise.race([
      page.evaluate(async () => {
        const fontPromise = document.fonts && document.fonts.ready
          ? document.fonts.ready.catch(() => {})
          : Promise.resolve();
        const imagePromises = Array.from(document.images || []).map(img => {
          if (img.src === '') return Promise.resolve();
          return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
        });
        await Promise.all([fontPromise, Promise.all(imagePromises)]);
      }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Gambar/font dokumen gagal dimuat dalam 15 detik.')), 15000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
module.exports = { safeTemplateData, securePage, loadPdfContent };
