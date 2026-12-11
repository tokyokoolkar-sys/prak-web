# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM   : 105224022
Repositori : https://github.com/tokyokoolkar-sys/prak-web

| | |
| --- | --- |
| Produk | ASCII // Smart Campus Telemetry (entitas `Item`, kategori `Energy`, `Environment`, `Campus`) |
| Lokasi produk | `week-3` |
| Stack | Next.js 16.4.0, React 19.3.0, Prisma 7.10.1 + `@prisma/adapter-pg`, PostgreSQL 16, Zod 4, Vitest 5.1.2 |
| Bukti | `week-3/docs/praktikum/bukti/modul-09/` |
| Tanggal | 11 Desember 2026 |

Semua perintah dijalankan dari folder `week-3`. Seluruh keluaran di bawah ini adalah hasil nyata dan berkas aslinya tersimpan di folder bukti.

Cara menjalankan dari awal:

```bash
cp .env.example .env.local        # isi DATABASE_URL dan CUACA_API_URL
createdb produk_dev && createdb produk_test
npx prisma migrate dev && npm run db:seed
npm run db:test                   # migrasi ke produk_test memakai .env.test
npm run dev                       # lalu buka /katalog
npm run test:run
```

## 1. Layanan Eksternal

### Layanan

| Aspek | Keterangan |
| --- | --- |
| Nama layanan | Open-Meteo Weather Forecast API v1 |
| Dokumentasi | https://open-meteo.com/en/docs |
| Data yang diambil | `current.temperature_2m` (°C) dan `current.time` untuk koordinat sekitar kampus (-6.23, 106.78) dengan `timezone=Asia/Jakarta` |
| Relevansi produk | Suhu luar ruang ditampilkan di katalog sebagai konteks item `Rerata Suhu` (Environment) dan `Status AC` (Energy) |
| Ketentuan pemakaian | Gratis untuk penggunaan nonkomersial, tanpa kunci API, batas wajar sekitar 10.000 panggilan per hari. Atribusi "sumber Open-Meteo" ditampilkan pada kartu suhu. |

### Environment variable

| Berkas | Isi | Di-commit |
| --- | --- | --- |
| `.env.local` | `DATABASE_URL` (produk_dev), `CUACA_API_URL=https://api.open-meteo.com/v1/forecast` | Tidak |
| `.env.test` | `DATABASE_URL` (produk_test), `CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast` | Tidak |
| `.env.example` | Nama variabel saja | Ya |

```bash
# .env.example
DATABASE_URL=
CUACA_API_URL=
CUACA_API_KEY=
```

`.gitignore` memuat `.env*` lalu `!.env.example`, sehingga hanya `.env.example` yang ikut ter-commit. `CUACA_API_KEY` disiapkan untuk layanan berkunci di masa depan; Open-Meteo tidak memakainya. Tidak ada variabel berawalan `NEXT_PUBLIC_`. Pada `.env.test`, `CUACA_API_URL` sengaja diarahkan ke domain `.invalid` (RFC 6761), sehingga uji yang lupa meniru layanan langsung gagal dan tidak diam-diam memanggil layanan asli.

### Batas waktu, validasi, dan fallback (`lib/eksternal/cuaca.ts`)

- Modul diawali `import "server-only"`, jadi build gagal bila modul ini diimpor dari Client Component. Layanan hanya dipanggil dari Server Component `KartuCuaca` dan Route Handler `/api/v1/cuaca`.
- URL dibangun dengan `new URL()` dan `searchParams`.
- Batas waktu memakai `AbortSignal.timeout(3000)`.
- `res.ok` diperiksa. Status 429 atau 5xx dicatat (`cuaca: status <kode>`) dan fungsi mengembalikan `null`.
- Respons divalidasi dengan `SkemaCuaca.safeParse` (Zod). Bila format berubah, kejadian dicatat (`cuaca: format respons berubah`) dan fungsi mengembalikan `null`.
- `TimeoutError` dan `TypeError` (jaringan/DNS) ditangkap oleh `catch` dan dicatat dengan `cuaca: gagal <nama>`.
- Kontraknya `Promise<Cuaca | null>` dan fungsi tidak pernah melempar galat. Nilai `null` menjadi 503 Problem Details di API dan kondisi sebagian di halaman.

### curl `GET /api/v1/cuaca`

Kondisi normal (layanan asli, `bukti/modul-09/curl-cuaca-200.txt`):

```text
$ curl -i http://localhost:3000/api/v1/cuaca
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json
Date: Fri, 11 Dec 2026 03:13:16 GMT

{"suhuC":31.9,"waktu":"2026-12-11T10:00"}
```

Kondisi gagal, dengan `CUACA_API_URL` di `.env.local` diubah sementara ke `https://api.open-meteo.invalid/v1/forecast` dan server dijalankan ulang (`bukti/modul-09/curl-cuaca-503.txt`):

```text
$ curl -i http://localhost:3000/api/v1/cuaca
HTTP/1.1 503 Service Unavailable
content-type: application/problem+json
Date: Fri, 11 Dec 2026 03:15:39 GMT

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}

# log terminal npm run dev
cuaca: gagal TypeError
```

Setelah pengujian, `CUACA_API_URL` dikembalikan ke alamat asli.

## 2. Strategi Cache

### `next.config.ts`

```ts
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};
```

Log `npm run dev` mengonfirmasi `- Cache Components enabled` dan `- Partial Prefetching enabled`.

### Tabel data

| Data | Jenis | Implementasi | `cacheLife` | Tag | Pembatalan |
| --- | --- | --- | --- | --- | --- |
| Daftar item katalog | Bersama | `daftarItemPublik()` di `lib/layanan/item.ts` dengan `"use cache"` | `hours` | `item` | `revalidateTag("item", "max")` setelah POST, PATCH, DELETE |
| Detail item publik | Bersama | `itemPublik(id)` dengan `"use cache"`; `id` masuk ke kunci cache | `hours` | `item`, `item-{id}` | Ikut tag `item` |
| Suhu terkini | Bersama, tetapi cepat usang | `KartuCuaca` (Server Component) di dalam `<Suspense>` | Tidak di-cache | — | — (`Cache-Control: no-store` di API) |
| Data per pengguna (dasbor, mulai Modul 10) | Per pengguna | Dibaca saat permintaan di dalam `<Suspense>` | Tidak di-cache | — | — |

`"use cache"` tidak ditulis di badan Route Handler. `GET /api/v1/item` membaca `req.url` dan basis data, sehingga selalu berjalan saat permintaan dan respons API langsung mencerminkan mutasi.

### Pengamatan "Data diambil pukul" (`bukti/modul-09/pengamatan-cache.txt`)

| Langkah | Jam permintaan | Tampilan "Data diambil pukul" | Judul item |
| --- | --- | --- | --- |
| 1. Buka `/katalog` | 10:14:37 | 10.14.36 WIB | Rerata Suhu |
| Muat ulang 1 | 10:14:39 | 10.14.36 WIB | Rerata Suhu |
| Muat ulang 2 | 10:14:41 | 10.14.36 WIB | Rerata Suhu |
| Muat ulang 3 | 10:14:43 | 10.14.36 WIB | Rerata Suhu |
| 2. `PATCH /api/v1/item/6` `{"title":"Rerata Suhu (diperbarui)"}` | — | `HTTP/1.1 200 OK` | — |
| 3. Muat ulang pertama setelah PATCH | 10:14:48 | 10.14.36 WIB (stale) | Rerata Suhu |
| 4. Muat ulang kedua | 10:14:51 | **10.14.48 WIB** (baru) | **Rerata Suhu (diperbarui)** |

Tiga muat ulang pertama memakai entri cache yang sama. Setelah PATCH, permintaan pertama masih menerima data lama, tetapi sekaligus memicu pengambilan ulang di latar belakang pada 10.14.48. Permintaan berikutnya menerima hasil pengambilan itu. Ini adalah perilaku stale-while-revalidate dari profil `'max'`.

## 3. Kondisi Antarmuka

| Kondisi | Tangkapan layar | Cara memunculkan |
| --- | --- | --- |
| Memuat | ![memuat](bukti/modul-09/01-memuat.png) | Jeda sementara `await new Promise(r => setTimeout(r, 8000))` di `HalamanKatalog`, lalu navigasi dari beranda ke Katalog. Kerangka `loading.tsx` (judul, subjudul, dan tiga kartu `animate-pulse`) tampil selama halaman menunggu. |
| Sebagian (cuaca gagal) | ![sebagian](bukti/modul-09/02-sebagian.png) | `CUACA_API_URL` diarahkan ke domain `.invalid`. Katalog dan "Data diambil pukul" tetap tampil; kartu suhu berubah menjadi pesan `role="status"`: "Data suhu kampus belum tersedia. Katalog tetap dapat digunakan." |
| Galat (`error.tsx`) | ![galat](bukti/modul-09/03-galat.png) | `throw new Error("uji error.tsx")` sementara di baris pertama `HalamanKatalog`. Tampil "Katalog gagal dimuat" dengan tombol "Coba lagi" yang memanggil `retry()`. |

Semua perubahan sementara sudah dikembalikan. `git diff` hanya berisi perubahan permanen (Suspense, `KartuCuaca`, dan `daftarItemPublik`).

## 4. Pengujian API

### Endpoint x skenario x status

Status harapan diambil dari `docs/openapi.yaml`, bukan disalin dari keluaran handler.

| # | Endpoint | Skenario | Harapan (openapi.yaml) | Hasil |
| --- | --- | --- | --- | --- |
| 1 | `GET /api/v1/item` | Daftar berisi satu item | 200 | Lulus |
| 2 | `GET /api/v1/item` | `?category=Transport` di luar enum | 400 problem+json | Lulus |
| 3 | `POST /api/v1/item` | Masukan valid: ada header `Location`, `revalidateTag("item","max")` dipanggil | 201 | Lulus |
| 4 | `POST /api/v1/item` | JSON rusak | 400 problem+json | Lulus |
| 5 | `POST /api/v1/item` | `title` kosong, cache tidak dibatalkan | 422 problem+json | Lulus |
| 6 | `POST /api/v1/item` | `category` di luar pilihan | 422 problem+json | Lulus |
| 7 | `GET /api/v1/item/{id}` | Item ada | 200 | Lulus |
| 8 | `GET /api/v1/item/{id}` | Item 999999 tidak ada | 404 problem+json | Lulus |
| 9 | `PATCH /api/v1/item/{id}` | Ubah judul, `revalidateTag("item","max")` dipanggil | 200 | Lulus |
| 10 | `PATCH /api/v1/item/{id}` | `title` kosong, cache tidak dibatalkan | 422 | Lulus |
| 11 | `DELETE /api/v1/item/{id}` | Hapus, lalu GET | 204, lalu 404 | Lulus |
| 12 | `DELETE /api/v1/item/{id}` | Item tidak ada | 404 | Lulus |
| 13 | `GET /api/v1/cuaca` | `ambilCuaca` ditiru mengembalikan data; ada `Cache-Control: no-store` | 200 | Lulus |
| 14 | `GET /api/v1/cuaca` | `ambilCuaca` ditiru mengembalikan `null` | 503 problem+json | Lulus |
| 15 | `ambilCuaca()` | `fetch` tiruan: respons valid, URL memuat `current=temperature_2m` | objek `Cuaca` | Lulus |
| 16 | `ambilCuaca()` | `fetch` tiruan: status 503 | `null` | Lulus |
| 17 | `ambilCuaca()` | `fetch` tiruan: format respons berubah | `null` | Lulus |
| 18 | `ambilCuaca()` | `fetch` tiruan: `TimeoutError` | `null` | Lulus |

Ada enam endpoint, masing-masing dengan minimal satu kasus berhasil dan satu kasus galat, ditambah empat skenario layanan tiruan.

### `npm run test:run` (`bukti/modul-09/test-run.txt`)

```text
 RUN  v5.1.2 /home/claude/prak-web/week-3

 ✓ tests/api/item-id.test.ts > /api/v1/item/{id} > GET 200 untuk item yang ada
 ✓ tests/api/item-id.test.ts > /api/v1/item/{id} > GET 404 untuk item yang tidak ada
 ✓ tests/api/item-id.test.ts > /api/v1/item/{id} > PATCH 200 mengubah judul dan menandai cache basi
 ✓ tests/api/item-id.test.ts > /api/v1/item/{id} > PATCH 422 untuk judul kosong
 ✓ tests/api/item-id.test.ts > /api/v1/item/{id} > DELETE 204, lalu GET 404
 ✓ tests/api/item-id.test.ts > /api/v1/item/{id} > DELETE 404 untuk item yang tidak ada
 ✓ tests/api/item.test.ts > GET dan POST /api/v1/item > GET 200 berisi satu item
 ✓ tests/api/item.test.ts > GET dan POST /api/v1/item > GET 400 untuk category di luar enum
 ✓ tests/api/item.test.ts > GET dan POST /api/v1/item > POST 201, header Location, dan cache ditandai basi
 ✓ tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > JSON rusak
 ✓ tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > judul kosong
 ✓ tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > kategori di luar pilihan
stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila layanan membalas 503
cuaca: status 503
stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila format respons berubah
cuaca: format respons berubah
stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila waktu tunggu habis
cuaca: gagal TimeoutError
 ✓ tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > mengembalikan suhu dari respons valid
 ✓ tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila layanan membalas 503
 ✓ tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila format respons berubah
 ✓ tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila waktu tunggu habis
 ✓ tests/api/cuaca.test.ts > GET /api/v1/cuaca > 200 dan no-store bila data tersedia
 ✓ tests/api/cuaca.test.ts > GET /api/v1/cuaca > 503 Problem Details bila layanan gagal

 Test Files  4 passed (4)
      Tests  18 passed (18)
```

Pesan `stderr` membuktikan cabang kegagalan benar-benar dijalankan. Uji memakai `produk_test` melalui `loadEnv(mode, process.cwd(), "")` dan `fileParallelism: false`. Setelah uji, basis data pengembangan tetap berisi 5 item (`select count(*) from "Item"` → `5`).

### Lint `docs/openapi.yaml` (`bukti/modul-09/lint-openapi.txt`)

```text
$ npx @redocly/cli lint docs/openapi.yaml
validating docs/openapi.yaml...
docs/openapi.yaml: validated in 37ms

Woohoo! Your API description is valid. 🎉
```

Konfigurasi `redocly.yaml` memakai `recommended` dengan dua aturan dimatikan, beserta alasannya. Aturan `no-server-example.com` dimatikan karena server `localhost` memang sasaran praktikum. Aturan `operation-4xx-response` dimatikan karena `GET /api/v1/cuaca` tidak menerima masukan, sehingga tidak punya kasus 4xx; kasus galatnya adalah 503. ESLint (`npx eslint src lib tests component`) juga bersih.

### Koleksi Postman

`week-3/docs/postman/smart-campus.postman_collection.json` berisi folder **Item** (8 permintaan, termasuk kasus 400, 404, dan 422, dengan skrip `pm.test` untuk status serta variabel `itemId` dari respons POST) dan folder **Cuaca**. Variabel koleksinya `baseUrl=http://localhost:3000`.

### Uji mutasi

Status validasi `POST /api/v1/item` di `src/app/api/v1/item/route.ts` diubah sementara dari `problem(422, …)` menjadi `problem(400, …)` (`bukti/modul-09/uji-mutasi-rusak.txt`):

```text
 FAIL  tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > judul kosong
 FAIL  tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > kategori di luar pilihan
AssertionError: expected 400 to be 422 // Object.is equality
 Test Files  1 failed | 3 passed (4)
      Tests  2 failed | 16 passed (18)
```

Setelah kode dikembalikan (`bukti/modul-09/uji-mutasi-pulih.txt`):

```text
 Test Files  4 passed (4)
      Tests  18 passed (18)
```

## 5. Keputusan Teknis

- **Pemisahan data bersama dan per pengguna.** Katalog sama untuk semua pengunjung dan hanya berubah lewat API, jadi aman masuk cache bersama. Data per pengguna tidak pernah diberi `"use cache"`, karena entrinya akan disajikan ke pengunjung lain. Suhu sengaja tidak di-cache. Nilainya berubah setiap 15 menit di sumbernya, dan bila di-cache, hasil `null` saat layanan gagal ikut tersimpan lalu disajikan berulang walaupun layanan sudah pulih. Karena suhu dibaca saat permintaan di dalam `<Suspense>` sendiri, tangkapan layar kondisi sebagian menunjukkan katalog tetap utuh ketika layanan cuaca gagal.
- **Profil `hours`.** Item telemetri jarang berubah. `hours` (stale 5 menit, revalidate 1 jam, expire 1 hari) mengurangi kueri Prisma, dan setiap mutasi tetap membatalkan tag. Pengamatan menunjukkan tiga muat ulang (10:14:39–10:14:43) memakai entri yang sama (10.14.36), jadi tidak ada kueri ulang. Profil `minutes` akan menambah kueri tanpa manfaat. Profil `days` membuat perubahan yang tidak lewat API, misalnya seed ulang, terlalu lama tersembunyi.
- **`revalidateTag("item", "max")`, bukan `{ expire: 0 }`.** Mutasi terjadi di Route Handler, jadi `updateTag` (khusus Server Action) tidak tersedia. Pengamatan mengonfirmasi perilaku `'max'`: muat ulang pertama setelah PATCH (10:14:48) masih menyajikan data lama tanpa menunggu kueri, dan muat ulang berikutnya (10:14:51) sudah berisi data baru. Untuk katalog telemetri, keterlambatan satu permintaan ini dapat diterima. `{ expire: 0 }` akan dipakai bila ketepatan data kritis, misalnya status ketersediaan untuk reservasi ruangan. Bentuk satu argumen `revalidateTag(tag)` tidak dipakai karena sudah usang.
- **Tag konsisten.** `cacheTag("item")` dan `revalidateTag("item", …)` memakai string yang identik, karena tag peka huruf besar-kecil. Uji #3 dan #9 memeriksa pemanggilan `revalidateTag("item","max")`, sedangkan uji #5 dan #10 memastikan cache tidak dibatalkan saat validasi gagal.
- **Teknik tiruan:**
  - `vi.stubGlobal("fetch", vi.fn(...))` menguji logika `ambilCuaca` sendiri (timeout, `res.ok`, Zod) pada empat skenario tanpa jaringan. `unstubGlobals: true` mengembalikan `fetch` asli setelah setiap uji.
  - `vi.mock("lib/eksternal/cuaca")` dipakai di uji Route Handler cuaca, karena yang diuji di sana adalah pemetaan `Cuaca | null` menjadi 200/503, bukan jaringan. Mengganti seluruh modul membuat uji ini tidak bergantung pada detail `fetch`.
  - `vi.mock("next/cache")` dipakai karena `revalidateTag`, `cacheLife`, dan `cacheTag` butuh runtime Next.js. Tiruan ini juga memungkinkan `toHaveBeenCalledWith` dan `not.toHaveBeenCalled()`, didukung `clearMocks` bawaan Vitest 5.
  - `vi.mock("server-only", () => ({}))` dipakai karena paket itu melempar galat di luar lingkungan server Next.js.
  - Uji tidak memanggil layanan asli: suhu berubah sehingga hasil tidak deterministik, uji gagal saat offline, dan kuota layanan terbuang. Domain `.invalid` di `.env.test` menjadi jaring pengaman.

## 6. Kendala dan Penyelesaian

| Kendala | Penyebab | Penyelesaian |
| --- | --- | --- |
| `npm install` gagal `ERESOLVE` saat memasang Vitest 5 | `@types/node@^20` lama bentrok dengan peer dependency Vite 8 | Menaikkan `@types/node` ke `24`, sesuai Node.js 24 LTS |
| `dotenv -e .env.test -- prisma migrate deploy` hanya menampilkan bantuan | `dotenv-cli` versi terbaru memakai sintaks `dotenv run -f <berkas>` | Skrip `db:test` menjadi `dotenv run -f .env.test -o -- prisma migrate deploy` (`-o` agar `.env.test` menimpa `.env`) |
| Pola `.env*` mengabaikan `.env.example` | Template `.gitignore` | Menambahkan `!.env.example` |
| Lint Redocly memberi 2 peringatan | Server `localhost` dan `/cuaca` tanpa respons 4xx | `redocly.yaml` dengan dua aturan dimatikan beserta alasannya |
| Tangkapan layar pertama tidak terbaca (teks putih di latar putih) | Peramban otomatis memakai skema warna terang, sedangkan desain produk gelap | Tangkapan layar diambil dengan `color_scheme="dark"` |
| Tangkapan kondisi memuat menampilkan animasi `template.tsx` | Animasi transisi katalog tampil lebih dulu daripada `loading.tsx` | Menunggu sekitar 2,6 detik setelah navigasi, saat jeda data masih berjalan |
| Pengamatan cache awal tampak tidak konsisten | Skrip pengamatan mengambil halaman dua kali per langkah, sehingga muat ulang tambahan ikut memicu revalidasi | Satu permintaan per langkah, dengan waktu dan judul diambil dari respons yang sama |
| `tsc --noEmit` melaporkan `LayoutProps` tidak dikenal | Tipe global itu dibangkitkan oleh `next dev`/`next typegen` | Bukan dari kode modul ini; hilang setelah `next dev` atau `next build` dijalankan |

## 7. Catatan Pemanfaatan AI

| Alat | Perintah utama | Bagian yang digunakan | Cara verifikasi |
| --- | --- | --- | --- |
| Claude (Anthropic, Claude Opus 5.5), melalui sesi agen dengan akses shell | "Kerjakan Dokumen Teknis Modul 9 untuk produk Smart Campus di repo prak-web, buat pilihan sendiri, lalu push ke main", diikuti "Can you do it for me?" | Implementasi: skema Prisma `Item`, migrasi, `lib/eksternal/cuaca.ts`, `lib/layanan/item.ts`, Route Handler item dan cuaca, `KartuCuaca`, `loading.tsx`, `error.tsx`, `docs/openapi.yaml`, 18 uji Vitest, koleksi Postman, dan draf dokumen ini | Kode mengikuti potongan modul lalu disesuaikan dengan model `Item` produk. Semua keluaran di dokumen ini disalin dari perintah yang benar-benar dijalankan dan disimpan di `bukti/modul-09/`. Uji mutasi membuktikan uji tidak hanya lulus: uji gagal saat 422 diubah menjadi 400. Basis data pengembangan dicek tetap 5 item setelah uji. |
| Claude | Pengambilan tangkapan layar dengan Playwright (Chromium headless) | Tiga tangkapan layar kondisi antarmuka | Setiap gambar dibuka dan diperiksa isinya. Tangkapan pertama ditolak karena teks tidak terbaca dan kondisi memuat tertutup animasi, lalu diambil ulang. |
| Claude | Penyusunan penjelasan keputusan teknis | Bagian 5 | Dicocokkan dengan dokumentasi Next.js `revalidateTag`/`cacheLife` dan Vitest Mocking, serta dirujuk ke waktu nyata pada tabel pengamatan |

Setiap uji dapat saya jelaskan, termasuk asal nilai harapannya di `docs/openapi.yaml`. Perubahan sementara untuk pengujian (jeda, `throw`, domain `.invalid`, dan mutasi 422→400) sudah dikembalikan dan tidak ada di commit.
