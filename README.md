# Wedding Planner (Barra & Imel) v2.0

Aplikasi web Wedding Planner bergaya iOS Liquid Glass (Light & Dark mode) khusus untuk pasangan pengantin (Barra & Imel) dengan autentikasi Email & Password dan sinkronisasi real-time ke cloud. Dirancang siap di-hosting langsung di GitHub Pages.

## Struktur Folder

```text
wedding-planner/
├── index.html           # Shell aplikasi mobile-first, 5 tab utama & sub-halaman Planner
├── css/
│   └── styles.css       # Design system iOS Liquid Glass (Light & Dark)
├── js/
│   ├── config.js        # Konfigurasi koneksi & data default (4 Event, 20 Kategori HURUF BESAR)
│   ├── sync-manager.js  # Antrean offline-first & merge aman saat sinkronisasi
│   ├── ui-core.js       # Theme switcher, format Rupiah, modal/sheet, toast, drawer, back nav
│   ├── auth-store.js    # Auth (Email/Password), workspace RPC, Realtime, CRUD terpadu
│   ├── render-views.js  # Renderer Home, Budget+Vendor, Tugas, Tamu, Planner Hub & sub-modul, Setting
│   └── app.js           # Wiring event, pull-to-refresh & bootstrap aplikasi
├── supabase-schema.sql  # Dokumentasi skema database cloud v2.0
└── README.md
```

## Fitur Utama

- **Login Privat Pengantin (Email & Password)**: Tanpa pendaftaran publik dan tanpa Face ID, maksimal 2 akun (Barra & Imel). Profil menampilkan nama tampilan & peran pengantin (bukan email).
- **Home, Countdown & Ringkasan Progres**: Hitung mundur menuju 12 September 2027, info venue/WO/target tamu, grafik donut interaktif ringkasan budget (`Status` pembayaran dan `Event`), 4 progress bar langsung (`Tugas & Timeline`, `Persyaratan KUA`, `Seserahan & Mahar`, `Vendor Deal / DP`), kartu RSVP tamu, tombol privasi nominal, dan pull-to-refresh.
- **Budget & Vendor Terpadu**: 4 Event (`LAMARAN`, `AKAD`, `RESEPSI`, `HONEYMOON`), 20 kategori default berhuruf kapital (semua dapat ditambah/edit/hapus) lengkap dengan pencarian cepat, data vendor (nama, paket, kontak WA, jadwal TM, status vendor, catatan), dan tombol `Catat Pengeluaran` yang langsung terhubung.
- **Tugas & Timeline**: Checklist 21 tahapan persiapan dengan filter status, progress bar, target tanggal, PIC/vendor, status dropdown, dan catatan.
- **Daftar Tamu & RSVP**: Pencarian cepat, filter kategori tamu, target undangan, status undangan terkirim, RSVP, dan pintasan langsung ke WhatsApp.
- **Tab Planner (Pusat Modul Lengkap)**:
  - **Pengeluaran**: Buku kas transaksi (`DP`, `Cicilan`, `Pelunasan`, `Tunai`) yang bisa disinkronkan otomatis menambah/mengurangi `Dibayar` pada pos Budget & Vendor terkait (`synced_to_budget`).
  - **Persyaratan KUA**: 15 dokumen administrasi nikah dengan pihak terkait, instansi, status, dan checklist.
  - **Seserahan & Mahar**: 11 item dengan estimasi vs harga aktual, pembeli, status, dan checklist.
  - **Rundown Hari H**: 15 slot jadwal acara dengan waktu mulai/selesai, durasi, lokasi, PIC, vendor, dan catatan.
- **Setting (via Menu Drawer)**: Profil pernikahan lengkap (Nama Pasangan, Tanggal, Nama & No. HP CPP/CPW, Venue/Lokasi, WO, Target Tamu), profil saya, tema (Sistem / Terang / Gelap), Export/Import JSON, dan Reset Semua Value.

## Cara Preview Lokal

Jalankan server HTTP statis di dalam folder `wedding-planner`:

```bash
python3 -m http.server 8765
```

Lalu buka `http://localhost:8765` di browser.

## Hosting di GitHub Pages

1. Push seluruh isi folder `wedding-planner/` ke repositori GitHub.
2. Di GitHub, buka **Settings → Pages** dan pastikan deploy dari branch `main` folder `/ (root)`.
3. Pastikan URL GitHub Pages terdaftar di **Site URL** dan **Redirect URLs** pada konfigurasi Auth proyek.
