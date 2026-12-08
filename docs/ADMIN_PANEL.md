# Admin panel: label formulir dan dropdown

Panel tersedia di `/admin`, juga melalui tautan Admin pada halaman utama. Formulir karyawan tetap publik. Pengguna diarahkan ke `/admin/login` untuk masuk dengan email dan kata sandi. Panel memakai sidebar pada desktop dan menu yang dapat dibuka pada ponsel. Perubahan konfigurasi diperiksa kembali oleh gateway frontend dan backend.

## Mengaktifkan akses

1. Atur `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dengan nilai **sama** pada environment server frontend dan backend. Username tidak boleh mengandung `:`. Password minimal 8 karakter (disarankan minimal 16 karakter acak); gunakan password acak dari password manager. Jangan memakai prefix `NEXT_PUBLIC_` dan jangan commit file environment.
2. Atur juga `ADMIN_SESSION_SECRET` pada server frontend: gunakan nilai acak minimal 32 karakter. Kunci ini menandatangani cookie sesi dan tidak dikirim ke browser. Pada workspace lokal, kunci sudah dibuat di `.env.local`. Restart backend dan frontend setelah environment diperbarui. Pada Vercel, pasang ketiga environment frontend lalu redeploy.
3. Untuk Firebase Functions, simpan keduanya di Secret Manager lalu deploy ulang:

   ```bash
   firebase functions:secrets:set ADMIN_USERNAME
   firebase functions:secrets:set ADMIN_PASSWORD
   npm run firebase:deploy
   ```

   Jalankan dari direktori backend; CLI meminta nilainya secara interaktif. `BACKEND_API_SECRET` antarlayanan tetap diperlukan sesuai konfigurasi deployment sebelumnya.
4. Buka `/admin/login`, isi email dan kata sandi, lalu klik Masuk ke panel admin. `/admin` mengarahkan pengguna yang belum masuk ke halaman login. Gunakan tombol Keluar akun di sidebar untuk menghapus sesi browser. Tanpa konfigurasi akun/kunci sesi, endpoint login ditutup dengan HTTP 503.

Gunakan HTTPS pada production; HTTP hanya untuk loopback development atau akses melalui SSH tunnel. Akun ini merupakan satu akun pengelola berbasis environment, belum sistem multiadmin dengan audit pengguna. Sesi berlaku 8 jam melalui cookie HttpOnly, SameSite=Lax, dan Secure pada HTTPS/Vercel. Perubahan kredensial/kunci sesi membatalkan sesi lama. Logout menghapus cookie browser; salinan cookie yang sudah dicuri tetap berlaku sampai kedaluwarsa atau kunci/kredensial diganti. Endpoint login membatasi lima percobaan gagal per menit per instance; deployment banyak instance dapat menambahkan rate limit terpusat pada ingress.

## Penggunaan

Sidebar dikelompokkan berdasarkan fitur. **Pengajuan Izin** memuat header/label, jenis izin, dan atasan; **Pengajuan Cuti** memuat header/label, jenis cuti, dan atasan; **Pengajuan Dinas** memuat header/label dan atasan; **Izin Pekerjaan / K3** memuat header/label, aktivitas JSA, dan pejabat K3. **Pengaturan Portal** mengatur nama dan subjudul portal. Daftar atasan pada izin/cuti/dinas tetap memakai data bersama. Draft perubahan tetap tersimpan saat berpindah kelompok sampai tombol Simpan Perubahan diklik.

- **Teks Header & Judul Field:** ubah judul portal, judul/bagian formulir, dan label field pada izin, cuti, dinas, dan pekerjaan. Nama teknis field dan aturan bisnis tidak berubah.
- **Dropdown Atasan & Penyetuju:** tambah, edit, atau hapus nama dan jabatan atasan; daftar dipakai bersama oleh izin, cuti, dan dinas.
- **Dropdown JSA:** kelola aktivitas, bahaya, dan langkah aman pada formulir pekerjaan.
- **Dropdown Jenis Izin & Cuti:** tambah atau hapus kategori. Nama kategori harus unik; minimal satu kategori tiap jenis harus tersedia.
- **Pejabat & Dokumen K3:** kelola daftar koordinator lapangan, pengawas pekerjaan, dan petugas HSE beserta nomor telepon. Setiap peran memiliki dropdown petugas default; nomor telepon mengikuti nama. Buka **Kelola daftar petugas** untuk menambah, mengedit, atau menghapus pilihan (minimal satu petugas per peran). Pada formulir pekerjaan, ketiganya berbentuk dropdown dan telepon otomatis hanya-baca. Nama pengesahan HSE/koordinator ikut diperbarui ketika petugas dipilih. Perusahaan pemohon tetap dapat diatur terpisah.
- Klik **Simpan Perubahan** setelah mengedit. Perubahan yang gagal disimpan tetap menjadi draft pada panel dan tidak dilaporkan berhasil.
- **Reset Default** menyiapkan draft default; pengaturan bersama baru berubah setelah disimpan.

Pengaturan teks hanya berlaku pada halaman formulir, bukan judul atau label tetap template PDF. Kategori baru yang dipilih pengguna tetap disertakan sebagai data pengajuan pada PDF. Dokumen/PDF yang sudah diunduh tidak diubah.

Pengguna yang membuka formulir setelah penyimpanan akan mengambil konfigurasi terbaru dari server. Tab pada browser yang sama menerima pembaruan cache; perangkat lain perlu membuka ulang atau me-refresh halaman. Form pekerjaan mengambil data awal saat pertama dibuka agar perubahan konfigurasi tidak menimpa isian yang sedang dikerjakan.

## Penyimpanan dan operasi

- **MySQL mode:** konfigurasi disimpan sebagai JSON pada `CONFIG_DIR/app_config.json`, terpisah dari tabel pengajuan. Default development adalah `data/app_config.json` di backend. Penulisan memakai berkas sementara dan rename atomik; kesalahan storage diteruskan sebagai kegagalan API.
- **Server production:** atur `CONFIG_DIR=/srv/glink-portal/shared/config`, buat direktori dengan pemilik user service `glink`, dan sertakan dalam backup. Jangan menyimpan konfigurasi permanen di direktori release yang akan diganti saat deploy. Jika sudah ada konfigurasi lama di `data/app_config.json`, salin ke direktori persisten sebelum mengaktifkan `CONFIG_DIR`.
- **Firebase mode:** konfigurasi disimpan pada dokumen Firestore `settings/app_config` melalui backend. Browser tidak memerlukan akses tulis langsung ke Firestore.
- `GET /api/config` menyediakan konfigurasi formulir publik. Jangan masukkan kredensial atau data rahasia ke label/dropdown.
- Dua admin yang menyimpan bersamaan menggunakan perubahan terakhir yang berhasil disimpan. Versioning dan riwayat perubahan belum tersedia.
- Database lama dengan `ENUM` untuk jenis izin/cuti perlu dimigrasikan ke `VARCHAR(100)` seperti schema deployment saat ini agar kategori tambahan dapat disimpan. Backup dan periksa schema sebelum migrasi production.

## Pemeriksaan

Dari backend:

```bash
npm test
```

Dari frontend:

```bash
npm run test:config
npm run test:auth
npm run build
npm run test:public
```

Pengujian mencakup validasi konfigurasi, penolakan perubahan tanpa sesi admin, validasi tanda tangan dan kedaluwarsa sesi, login/logout, pembatasan percobaan login, penerusan kredensial hanya pada operasi admin, penanganan storage gagal, kompatibilitas konfigurasi lama, dan data kategori baru dalam template PDF.

Konfigurasi K3 lama yang hanya berisi satu nama/telepon per peran otomatis dibaca sebagai satu pilihan dropdown. Daftar baru disimpan pada `dropdowns.k3_personnel`; nilai default juga disalin ke `k3_officers` untuk kompatibilitas. Data pengajuan tetap menyimpan salinan nama/telepon yang dipilih saat dibuat, sehingga perubahan daftar tidak mengubah data pengajuan lama.
