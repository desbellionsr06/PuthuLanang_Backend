# ⚙️ Puthu Lanang - Backend API

REST API Express.js + TypeScript untuk Sistem Puthu Lanang Malang dengan MySQL, JWT, Zod, Firebase, Midtrans, Gemini, dan Fonnte.

## Prasyarat

- Node.js 20 atau lebih baru
- npm
- MySQL 8.x atau MariaDB yang kompatibel

## Instalasi Lokal

```bash
npm install
copy .env.example .env
npm run dev
```

PowerShell dapat mengganti `copy` dengan `Copy-Item .env.example .env`.

## Konfigurasi Lingkungan

Salin `.env.example` menjadi `.env`, lalu isi credential lokal. Minimal konfigurasi MySQL:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=
DB_NAME=puthu_lanang_db
JWT_SECRET=ganti-dengan-rahasia-panjang
ADMIN_SECRET=ganti-dengan-rahasia-admin
NODE_ENV=development
DEV_MODE=true
```

Jangan commit `.env`, service account Firebase, token, atau credential layanan. Gunakan credential berbeda untuk production.

## Database Lokal

1. Jalankan MySQL dan buat database `puthu_lanang_db`.
2. Jalankan skema baseline:

```bash
mysql -u root -p puthu_lanang_db < database/schema.sql
```

Backend juga mencoba bootstrap skema aman saat proses startup.

## Perintah Pengembangan

```bash
npm run dev
npm run typecheck
npm run build
npm test
npm start
```

Server development default berjalan pada `http://localhost:5000`.

## Health Check

```bash
curl http://localhost:5000/api/health
```

Endpoint health tidak menampilkan password, hostname database, atau credential provider. Code dan errno database hanya ditampilkan dalam mode development.

## Pengujian

Pengujian memakai Node.js test runner dan TypeScript transpile-only. Pengujian tidak boleh mengirim OTP, notifikasi FCM, permintaan Gemini, atau transaksi Midtrans nyata.

```bash
npm test
```

## Troubleshooting

- Pastikan MySQL aktif dan variabel DB_* sesuai.
- Jika JWT ditolak, periksa `JWT_SECRET` dan waktu sistem.
- Jika Fonnte tidak dikirim, periksa `FONNTE_TOKEN`, `FONNTE_TIMEOUT_MS`, dan gunakan `DEV_MODE=true` hanya untuk simulasi lokal.
- Jika Firebase tidak aktif, pastikan `GOOGLE_APPLICATION_CREDENTIALS` menunjuk ke service account yang aman dan tidak dikomit.
- Jika build gagal, jalankan `npm run typecheck` untuk melihat diagnostic lengkap.

Kontrak endpoint lengkap tersedia di `docs/api-reference.md`.
