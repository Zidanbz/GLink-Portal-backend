const fs = require('fs');
const puppeteer = require('puppeteer-core');

async function browserOptions() {
  if (process.env.VERCEL || (process.env.K_SERVICE && process.env.FUNCTIONS_EMULATOR !== 'true')) {
    const { default: chromium } = await import('@sparticuz/chromium');
    return {
      executablePath: await chromium.executablePath(),
      args: chromium.args,
      headless: true,
    };
  }
  const candidates = process.platform === 'darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    : ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  const executablePath = process.env.CHROME_EXECUTABLE_PATH || candidates.find((candidate) => fs.existsSync(candidate));
  if (!executablePath || !fs.existsSync(executablePath)) {
    throw new Error('Chrome tidak ditemukan. Atur CHROME_EXECUTABLE_PATH ke executable Chrome/Chromium.');
  }
  return {
    executablePath,
    headless: true,
    // Sandbox tetap aktif. Perbaiki dukungan sandbox OS jika Chrome gagal berjalan.
    args: ['--font-render-hinting=medium', '--no-sandbox', '--disable-setuid-sandbox'],
  };
}

let cachedBrowser = null;
let browserPromise = null;

async function getBrowser() {
  if (cachedBrowser && cachedBrowser.connected) {
    return cachedBrowser;
  }
  if (browserPromise) {
    return browserPromise;
  }
  browserPromise = (async () => {
    try {
      const opts = await browserOptions();
      const browser = await puppeteer.launch(opts);
      cachedBrowser = browser;
      browser.on('disconnected', () => {
        if (cachedBrowser === browser) {
          cachedBrowser = null;
        }
      });
      return browser;
    } finally {
      browserPromise = null;
    }
  })();
  return browserPromise;
}

module.exports = { browserOptions, getBrowser };
