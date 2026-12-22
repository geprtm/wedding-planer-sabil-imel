# Wedding Planner (Sabil & Imel)

Aplikasi web Wedding Planner bergaya iOS Liquid Glass (Light & Dark mode) dengan autentikasi Email & Password dan sinkronisasi real-time ke Supabase. Dirancang siap di-hosting langsung di GitHub Pages.

## Struktur Folder

```text
wedding-planner/
├── index.html           # Shell aplikasi mobile-first & 5 tab utama
├── css/
│   └── styles.css       # Design system iOS Liquid Glass (Light & Dark)
├── js/
│   ├── config.js        # Konfigurasi Supabase & data default (4 Event, 17 Kategori, 5 Tugas)
│   ├── sync-manager.js  # Antrean offline-first & merge aman saat sinkronisasi
│   ├── ui-core.js       # Theme switcher, format Rupiah, modal/sheet, toast, drawer
│   ├── auth-store.js    # Supabase Auth (Email/Password), workspace RPC, Realtime, CRUD
│   ├── render-views.js  # Renderer untuk Home, Budget, Tugas, Tamu, Setting, Notifikasi
│   └── app.js           # Wiring event & bootstrap aplikasi
├── supabase-schema.sql  # Dokumentasi skema database Supabase
└── README.md
```

## Fitur Utama

- **Login Privat Tim (Email & Password)**: Menggunakan Supabase Auth tanpa pendaftaran publik dan tanpa Face ID. Akun tim dibuat oleh admin di Supabase Dashboard. Akun pertama yang login otomatis menjadi **Owner** workspace, dan anggota berikutnya otomatis bergabung sebagai **Member** yang perannya dapat diatur (`Admin`, `Member`, `Viewer`, atau dicabut).
- **Home, Countdown & Grafik Donut**: Hitung mundur menuju hari pernikahan, grafik donut interaktif ringkasan budget (mode `Status` pembayaran dan `Per Event`), tombol privasi untuk menyembunyikan nominal, dan status sinkronisasi cloud.
- **Budget Tracker**: 4 Event (`LAM`, `AKAD`, `RESEPSI`, `HONEYMOON`), 17 kategori default + kategori kustom, input Rupiah auto-titik dengan tombol cepat, dan status otomatis (`BELUM DIISI`, `KURANG`, `LUNAS`, `KELEBIHAN`).
- **Checklist Tugas**: Filter status, progress bar otomatis, target tanggal, PIC/vendor, dan catatan.
- **Daftar Tamu & RSVP**: Pencarian cepat, filter kategori tamu, status undangan terkirim, status kehadiran RSVP, dan pintasan langsung ke WhatsApp.
- **Setting, Tim & Backup**: Kelola profil pernikahan, peran tim, tema (Sistem / Terang / Gelap), Export/Import JSON, dan Reset Semua Value ke 0.

## Cara Preview Lokal

Jalankan server HTTP statis di dalam folder `wedding-planner`:

```bash
python3 -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Cara Hosting di GitHub Pages

1. Push seluruh isi folder `wedding-planner/` ke repositori GitHub Anda.
2. Di GitHub, buka **Settings → Pages**.
3. Pada bagian **Build and deployment**, pilih **Deploy from a branch** → branch `main` → folder `/ (root)`, lalu klik **Save**.
4. Di **Supabase Dashboard → Authentication → URL Configuration**, tambahkan URL GitHub Pages Anda ke **Site URL** dan **Redirect URLs** (misalnya `https://<username>.github.io/<repo>/`).
