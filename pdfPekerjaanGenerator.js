const { PEKERJAAN_DOCUMENT_NUMBER } = require('./pekerjaanDocument');
const { safeTemplateData, securePage, loadPdfContent } = require('./pdfSafety');
const fs = require('fs');
const path = require('path');
const { getBrowser } = require('./browserOptions');
const dayjs = require('dayjs');
require('dayjs/locale/id');

dayjs.locale('id');

const headerImgBase64 = fs.readFileSync(path.join(__dirname, 'assets', 'header.png')).toString('base64');
const footerImgBase64 = fs.readFileSync(path.join(__dirname, 'assets', 'footer.png')).toString('base64');
const k3LogoBase64 = fs.existsSync(path.join(__dirname, 'assets', 'k3_logo.png'))
  ? fs.readFileSync(path.join(__dirname, 'assets', 'k3_logo.png')).toString('base64')
  : '';

function formatDateIndo(dateStr) {
  if (!dateStr) return dayjs().format('DD/MM/YYYY');
  const d = dayjs(dateStr);
  return d.isValid() ? d.format('DD/MM/YYYY') : dateStr;
}

function generatePekerjaanHtmlTemplate(data) {
  data = safeTemplateData(data);

  const tglSuratFormatted = formatDateIndo(data.tanggal_surat);
  const noDok = PEKERJAAN_DOCUMENT_NUMBER;
  const noRev = data.nomor_rev || '00';
  const hal = data.halaman || '1 dari 1';

  // Parse klasifikasi pekerjaan
  let klasifikasi = {};
  if (data.klasifikasi_pekerjaan) {
    try {
      klasifikasi = typeof data.klasifikasi_pekerjaan === 'string'
        ? JSON.parse(data.klasifikasi_pekerjaan)
        : data.klasifikasi_pekerjaan;
    } catch {}
  }

  // Parse perlengkapan items
  let perlengkapan = [];
  if (data.perlengkapan_items) {
    try {
      perlengkapan = typeof data.perlengkapan_items === 'string'
        ? JSON.parse(data.perlengkapan_items)
        : data.perlengkapan_items;
    } catch {}
  }
  if (!Array.isArray(perlengkapan)) perlengkapan = [];

  // Minimum 3 rows for neat table grid
  while (perlengkapan.length < 3) {
    perlengkapan.push({
      alat: '', alat_jumlah: '',
      mesin: '', mesin_jumlah: '',
      material: '', material_jumlah: '',
      alat_berat: '', alat_berat_jumlah: ''
    });
  }

  // Parse keselamatan items (JSA)
  let keselamatan = [];
  if (data.keselamatan_items) {
    try {
      keselamatan = typeof data.keselamatan_items === 'string'
        ? JSON.parse(data.keselamatan_items)
        : data.keselamatan_items;
    } catch {}
  }
  if (!Array.isArray(keselamatan)) keselamatan = [];

  // Default sample rows if empty
  if (keselamatan.length === 0) {
    keselamatan = [
      {
        no: 1,
        aktivitas: 'Bekerja di ketinggian atau memanjat tiang',
        potensi_bahaya: 'Terjatuh, tangga tergelincir, tiang roboh, kehilangan keseimbangan, tertimpa peralatan.',
        langkah_aman: 'Menggunakan full body harness dan helm keselamatan; memeriksa kondisi tangga dan tiang sebelum digunakan; memastikan tangga berdiri stabil; menggunakan sistem pengaman jatuh; menghentikan pekerjaan saat cuaca buruk.'
      },
      {
        no: 2,
        aktivitas: 'Bekerja di dekat jaringan listrik',
        potensi_bahaya: 'Tersengat listrik, induksi listrik, korsleting, terkena kabel terbuka.',
        langkah_aman: 'Menjaga jarak aman dari jaringan listrik; menggunakan APD sesuai risiko; tidak menyentuh kabel yang tidak diketahui sumbernya; berkoordinasi dengan petugas PLN apabila pekerjaan berdekatan dengan jaringan listrik; menghentikan pekerjaan jika kondisi tidak aman.'
      },
      {
        no: 3,
        aktivitas: 'Bekerja di pinggir jalan',
        potensi_bahaya: 'Tertabrak atau terserempet kendaraan, tertimpa kendaraan, kecelakaan akibat area kerja tidak memiliki pembatas.',
        langkah_aman: 'Menggunakan rompi keselamatan reflektif; memasang rambu peringatan dan traffic cone; menempatkan kendaraan operasional secara aman; memastikan area kerja memiliki pembatas dan pengaturan lalu lintas yang memadai.'
      },
      {
        no: 4,
        aktivitas: 'Bekerja di manhole atau ruang terbatas',
        potensi_bahaya: 'Kekurangan oksigen, paparan gas beracun, pingsan, terjebak, kesulitan evakuasi.',
        langkah_aman: 'Melakukan pengukuran kadar oksigen dan gas berbahaya sebelum masuk; menggunakan blower/ventilasi; menerapkan izin kerja ruang terbatas; menyediakan petugas pengawas di luar; menyiapkan sistem komunikasi dan evakuasi; menggunakan APD sesuai hasil identifikasi risiko.'
      }
    ];
  }

  // Parse peralatan keselamatan (APD)
  let apd = {};
  if (data.peralatan_keselamatan) {
    try {
      apd = typeof data.peralatan_keselamatan === 'string'
        ? JSON.parse(data.peralatan_keselamatan)
        : data.peralatan_keselamatan;
    } catch {}
  }

  const check = (val) => val ? '✓' : '&nbsp;';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Surat Izin Pekerjaan - ${data.pekerjaan || 'Formulir K3'}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 210mm;
      height: 297mm;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8.5pt;
      color: #000;
      line-height: 1.25;
      background: #fff;
    }
    .page-container {
      width: 210mm;
      height: 297mm;
      min-height: 297mm;
      max-height: 297mm;
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-sizing: border-box;
      margin: 0 auto;
      padding: 0;
      background: #fff;
      overflow: hidden;
    }
    .content-area {
      padding: 5mm 10mm 0 10mm;
      flex: 1;
    }
    .header-banner {
      width: 100%;
      text-align: right;
      margin-bottom: 3px;
    }
    .header-banner img {
      height: 38px;
      width: auto;
      object-fit: contain;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    .border-table th, .border-table td {
      border: 1px solid #000;
      padding: 1.5px 3.5px;
      vertical-align: middle;
    }
    .bg-section {
      background-color: #d9d9d9 !important;
      font-weight: bold;
      font-size: 8pt;
      padding: 2px 5px;
      border: 1px solid #000;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .bg-header-table {
      background-color: #f2f2f2 !important;
      font-weight: bold;
      text-align: center;
      font-size: 7.5pt;
    }
    .checkbox-box {
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 1px solid #000;
      text-align: center;
      line-height: 11px;
      font-size: 8pt;
      font-weight: bold;
      margin-right: 3px;
      vertical-align: middle;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    
    .top-meta-table {
      border: 1px solid #000;
      margin-bottom: 3px;
    }
    .top-meta-table td {
      border: 1px solid #000;
      padding: 2px 3px;
    }
    .doc-title {
      font-size: 13pt;
      font-weight: bold;
      text-align: center;
      letter-spacing: 1px;
    }
    .info-table td {
      border: 1px solid #000;
      padding: 1.5px 3.5px;
      font-size: 7.5pt;
    }
    .sig-table {
      border: 1px solid #000;
      margin-top: 4px;
    }
    .sig-table td {
      border: 1px solid #000;
      text-align: center;
      vertical-align: top;
      width: 33.33%;
      padding: 3px;
    }
    .sig-space {
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .sig-space img {
      max-height: 36px;
      max-width: 90%;
      object-fit: contain;
    }
    .footer-banner {
      width: 100%;
      margin: 0;
      padding: 0;
      line-height: 0;
    }
    .footer-banner img {
      width: 100%;
      height: auto;
      display: block;
      margin: 0;
      padding: 0;
    }
  </style>
</head>
<body>
  <div class="page-container">
    <div class="content-area">

  <!-- Top Banner Kop Surat -->
  <div class="header-banner">
    <img src="data:image/png;base64,${headerImgBase64}" alt="Globallink Header">
  </div>

  <!-- Document Header Box: Logo K3 | Title | Doc Meta -->
  <table class="top-meta-table">
    <tr>
      <!-- K3 Logo & Ahli K3 Umum -->
      <td style="width: 16%; text-align: center; vertical-align: middle; padding: 2px;">
        ${k3LogoBase64 ? `<img src="data:image/png;base64,${k3LogoBase64}" alt="K3 Logo" style="height: 36px; width: auto; object-fit: contain; display: block; margin: 0 auto 1px auto;">` : ''}
        <div style="font-size: 7pt; font-weight: bold; color: #15803d; line-height: 1;">Ahli K3 Umum</div>
      </td>

      <!-- Title -->
      <td style="width: 58%; text-align: center; vertical-align: middle;">
        <div class="doc-title">SURAT IZIN PEKERJAAN</div>
      </td>

      <!-- Doc Control Info -->
      <td style="width: 26%; vertical-align: middle; padding: 0;">
        <table style="width: 100%; font-size: 7.5pt;">
          <tr>
            <td style="border: none; border-bottom: 1px solid #000; border-right: 1px solid #000; width: 45%; padding: 2px 4px; font-weight: bold;">No Dok</td>
            <td style="border: none; border-bottom: 1px solid #000; padding: 2px 4px;">${noDok}</td>
          </tr>
          <tr>
            <td style="border: none; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 2px 4px; font-weight: bold;">No Rev</td>
            <td style="border: none; border-bottom: 1px solid #000; padding: 2px 4px;">${noRev}</td>
          </tr>
          <tr>
            <td style="border: none; border-bottom: 1px solid #000; border-right: 1px solid #000; padding: 2px 4px; font-weight: bold;">Tgl</td>
            <td style="border: none; border-bottom: 1px solid #000; padding: 2px 4px;">${tglSuratFormatted}</td>
          </tr>
          <tr>
            <td style="border: none; border-right: 1px solid #000; padding: 2px 4px; font-weight: bold;">Hal</td>
            <td style="border: none; padding: 2px 4px;">${hal}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  <!-- A. KLASIFIKASI PEKERJAAN -->
  <div class="bg-section">A. KLASIFIKASI PEKERJAAN</div>
  <table class="border-table" style="margin-bottom: 5px;">
    <tr>
      <td style="width: 16.66%;"><span class="checkbox-box">${check(klasifikasi.standar)}</span> Standar</td>
      <td style="width: 16.66%;"><span class="checkbox-box">${check(klasifikasi.kerja_panas)}</span> Kerja Panas</td>
      <td style="width: 16.66%;"><span class="checkbox-box">${check(klasifikasi.kerja_listrik)}</span> Kerja Listrik</td>
      <td style="width: 16.66%;"><span class="checkbox-box">${check(klasifikasi.ketinggian)}</span> Ketinggian</td>
      <td style="width: 16.66%;"><span class="checkbox-box">${check(klasifikasi.ruang_terbatas)}</span> Ruang Terbatas</td>
      <td style="width: 16.66%;"><span class="checkbox-box">${check(klasifikasi.galian)}</span> Galian</td>
    </tr>
  </table>

  <!-- B. INFORMASI PEKERJAAN -->
  <div class="bg-section">B. INFORMASI PEKERJAAN</div>
  <table class="info-table" style="margin-bottom: 5px;">
    <tr>
      <!-- Left Side -->
      <td style="width: 17%; font-weight: bold;">Pekerjaan</td>
      <td style="width: 2%;">:</td>
      <td style="width: 31%;">${data.pekerjaan || '-'}</td>
      <!-- Right Side -->
      <td style="width: 17%; font-weight: bold;">Petugas HSE</td>
      <td style="width: 2%;">:</td>
      <td style="width: 31%;">${data.petugas_hse || 'Viqi Zulfikar'}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Lokasi</td>
      <td>:</td>
      <td>${data.lokasi || '-'}</td>
      <td style="font-weight: bold;">Telp Petugas HSE</td>
      <td>:</td>
      <td>${data.telp_petugas_hse || '0895800710011'}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Nama Koordinator Lap</td>
      <td>:</td>
      <td>${data.nama_koordinator_lap || 'KAMARUDDIN'}</td>
      <td style="font-weight: bold;">Perusahaan Pemohon</td>
      <td>:</td>
      <td>${data.perusahaan_pemohon || 'PT Globallink Smart IT Solution'}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Telp Koordinator Lap</td>
      <td>:</td>
      <td>${data.telp_koordinator_lap || '082359433336'}</td>
      <td colspan="3" style="background: #f8fafc; font-weight: bold; text-align: center;">Daftar Pekerja & Jumlah</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Nama Pemohon</td>
      <td>:</td>
      <td>${data.nama_pemohon || '-'}</td>
      <td style="font-weight: bold;">Teknisi</td>
      <td>:</td>
      <td>${data.teknisi_jumlah ? `<strong>${data.teknisi_jumlah}</strong> - ` : ''}${data.teknisi_nama || '-'}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Telp Pemohon</td>
      <td>:</td>
      <td>${data.telp_pemohon || '-'}</td>
      <td style="font-weight: bold;">Driver</td>
      <td>:</td>
      <td>${data.driver_jumlah ? `<strong>${data.driver_jumlah}</strong> - ` : ''}${data.driver_nama || '-'}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Pengawas</td>
      <td>:</td>
      <td>${data.pengawas || 'VIQI ZULFIKAR'}</td>
      <td colspan="3" rowspan="2" style="background: #fff;"></td>
    </tr>
    <tr>
      <td style="font-weight: bold;">Telp Pengawas</td>
      <td>:</td>
      <td>${data.telp_pengawas || '085216111809'}</td>
    </tr>
  </table>

  <!-- C. PERLENGKAPAN KERJA -->
  <div class="bg-section">C. PERLENGKAPAN KERJA</div>
  <table class="border-table" style="margin-bottom: 3px; font-size: 7pt;">
    <thead>
      <tr class="bg-header-table">
        <th style="width: 17%;">ALAT</th>
        <th style="width: 8%;">JUMLAH</th>
        <th style="width: 17%;">MESIN</th>
        <th style="width: 8%;">JUMLAH</th>
        <th style="width: 17%;">MATERIAL</th>
        <th style="width: 8%;">JUMLAH</th>
        <th style="width: 17%;">ALAT BERAT</th>
        <th style="width: 8%;">JUMLAH</th>
      </tr>
    </thead>
    <tbody>
      ${perlengkapan.map(item => `
        <tr>
          <td>${item.alat || '&nbsp;'}</td>
          <td class="text-center">${item.alat_jumlah || '&nbsp;'}</td>
          <td>${item.mesin || '&nbsp;'}</td>
          <td class="text-center">${item.mesin_jumlah || '&nbsp;'}</td>
          <td>${item.material || '&nbsp;'}</td>
          <td class="text-center">${item.material_jumlah || '&nbsp;'}</td>
          <td>${item.alat_berat || '&nbsp;'}</td>
          <td class="text-center">${item.alat_berat_jumlah || '&nbsp;'}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- D. KESELAMATAN KERJA (JSA) -->
  <div class="bg-section">D. KESELAMATAN KERJA</div>
  <table class="border-table" style="margin-bottom: 3px; font-size: 6.8pt; line-height: 1.15;">
    <thead>
      <tr class="bg-header-table">
        <th style="width: 5%;">No</th>
        <th style="width: 28%;">Aktivitas</th>
        <th style="width: 32%;">Potensi Bahaya</th>
        <th style="width: 35%;">Langkah Aman Pekerjaan</th>
      </tr>
    </thead>
    <tbody>
      ${keselamatan.map((row, idx) => `
        <tr>
          <td class="text-center font-bold">${row.no !== undefined && row.no !== '' ? row.no : (idx + 1)}</td>
          <td>${row.aktivitas || '&nbsp;'}</td>
          <td>${row.potensi_bahaya || '&nbsp;'}</td>
          <td>${row.langkah_aman || '&nbsp;'}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- E. PERALATAN KESELAMATAN -->
  <div class="bg-section">E. PERALATAN KESELAMATAN</div>
  <table class="border-table" style="margin-bottom: 3px; font-size: 7pt;">
    <thead>
      <tr class="bg-header-table">
        <th colspan="3" style="width: 65%;">Alat Pelindung Diri</th>
        <th style="width: 35%;">Perlengkapan Keselamatan</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="width: 22%;"><span class="checkbox-box">${check(apd.helm)}</span> Helm</td>
        <td style="width: 22%;"><span class="checkbox-box">${check(apd.sarung_katun)}</span> Sarung Tangan Katun</td>
        <td style="width: 21%;"><span class="checkbox-box">${check(apd.sarung_kulit)}</span> Sarung Kulit</td>
        <td style="width: 35%;"><span class="checkbox-box">${check(apd.radio_telekomunikasi)}</span> Radio Telekomunikasi</td>
      </tr>
      <tr>
        <td><span class="checkbox-box">${check(apd.kacamata)}</span> Kacamata</td>
        <td><span class="checkbox-box">${check(apd.sarung_karet)}</span> Sarung Tangan Karet</td>
        <td><span class="checkbox-box">${check(apd.sarung_las)}</span> Sarung Tangan Las</td>
        <td><span class="checkbox-box">${check(apd.rambu_keselamatan)}</span> Rambu/Tanda Keselamatan</td>
      </tr>
      <tr>
        <td><span class="checkbox-box">${check(apd.sabuk_keselamatan)}</span> Sabuk Keselamatan</td>
        <td><span class="checkbox-box">${check(apd.full_body_harness)}</span> Full Body Harness</td>
        <td><span class="checkbox-box">${check(apd.sepatu_keselamatan)}</span> Sepatu Keselamatan</td>
        <td><span class="checkbox-box">${check(apd.jaring_tali_keselamatan)}</span> Jaring/Tali Keselamatan</td>
      </tr>
      <tr>
        <td><span class="checkbox-box">${check(apd.safety_vest)}</span> Safety Vest</td>
        <td colspan="2"><span class="checkbox-box">${check(apd.lainnya)}</span> Lainnya: ${apd.lainnya_text || ''}</td>
        <td><span class="checkbox-box">${check(apd.alat_lainnya)}</span> Lainnya: ${apd.alat_lainnya_text || ''}</td>
      </tr>
    </tbody>
  </table>

  <!-- TANDA TANGAN / PENGESAHAN -->
  <table class="sig-table">
    <tr style="background: #f8fafc; font-weight: bold; font-size: 8pt;">
      <td>Diajukan Oleh</td>
      <td>Disetujui Oleh<br><span style="font-weight: normal; font-size: 7.5pt;">PLT HSE</span></td>
      <td>Diketahui oleh<br><span style="font-weight: normal; font-size: 7.5pt;">Field Operation</span></td>
    </tr>
    <tr>
      <td>
        <div class="sig-space">
          ${data.pemohon_tanda_tangan ? `<img src="${data.pemohon_tanda_tangan}" alt="TTD Pemohon">` : ''}
        </div>
        <div class="font-bold" style="border-top: 1px dotted #666; padding-top: 2px;">
          Nama: ${data.pemohon_nama || data.nama_pemohon || '( .................................... )'}
        </div>
      </td>
      <td>
        <div class="sig-space">
          ${data.hse_tanda_tangan ? `<img src="${data.hse_tanda_tangan}" alt="TTD HSE">` : ''}
        </div>
        <div class="font-bold" style="border-top: 1px dotted #666; padding-top: 2px;">
          Nama: ${data.hse_nama || 'Viqi Zulfikar'}
        </div>
      </td>
      <td>
        <div class="sig-space">
          ${data.field_operation_tanda_tangan ? `<img src="${data.field_operation_tanda_tangan}" alt="TTD FO">` : ''}
        </div>
        <div class="font-bold" style="border-top: 1px dotted #666; padding-top: 2px;">
          Nama: ${data.field_operation_nama || 'Kamaruddin'}
        </div>
      </td>
    </tr>
  </table>
    </div>

    <!-- Footer Banner: Flush at bottom, edge-to-edge -->
    <div class="footer-banner">
      <img src="data:image/png;base64,${footerImgBase64}" alt="Globallink Footer">
    </div>
  </div>

</body>
</html>`;
}

async function generatePekerjaanPdfFromData(data) {
  const htmlContent = generatePekerjaanHtmlTemplate(data);
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    await securePage(page);
    await loadPdfContent(page, htmlContent);
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '0',
        right: '0',
        bottom: '0',
        left: '0'
      }
    });
    return pdfBuffer;
  } finally {
    await page.close();
  }
}

module.exports = {
  generatePekerjaanHtmlTemplate,
  generatePekerjaanPdfFromData
};
