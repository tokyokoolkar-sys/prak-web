# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM   : 105224022
Repositori : https://github.com/tokyokoolkar-sys/prak-web
Produk     : ASCII // Smart Campus Telemetry (entitas `Item`, kategori `Energy`, `Environment`, `Campus`)
Stack      : Next.js 16.4, React 19.3, Prisma 7, PostgreSQL 18, Vitest 5.x, Node.js 24 LTS

## 1. Layanan Eksternal

### Layanan yang dipakai

| Aspek | Keterangan |
| --- | --- |
| Nama layanan | Open-Meteo Weather Forecast API v1 |
| Dokumentasi | https://open-meteo.com/en/docs |
| Data yang diambil | `current.temperature_2m` (°C) dan `current.time` untuk koordinat sekitar kampus (-6.23, 106.78), `timezone=Asia/Jakarta` |
| Relevansi produk | Suhu luar ruang ditampilkan di katalog sebagai konteks untuk item kategori `Environment` (Rerata Suhu) dan `Campus` (Status AC, Status Kipas Angin) |
| Ketentuan pemakaian | Gratis untuk penggunaan nonkomersial, tanpa kunci API, batas wajar sekitar 10.000 panggilan/hari. Atribusi "sumber Open-Meteo" ditampilkan di kartu suhu. |

### Environment variable

Nilai asli disimpan di `.env.local` (tidak di-commit). `.gitignore` memuat `.env*` lalu `!.env.example`.

```bash
# .env.example
DATABASE_URL=
CUACA_API_URL=
CUACA_API_KEY=
```

`CUACA_API_KEY` disiapkan untuk berjaga-jaga bila nanti pindah ke layanan berkunci. Open-Meteo tidak memakainya. Tidak ada variabel berawalan `NEXT_PUBLIC_`, jadi alamat layanan tidak masuk ke bundel peramban. Pada `.env.test`, `CUACA_API_URL` sengaja diarahkan ke `https://api.open-meteo.invalid/v1/forecast` supaya uji yang lupa meniru layanan langsung gagal.

### Batas waktu, validasi, dan fallback (`lib/eksternal/cuaca.ts`)

- Modul diawali `import "server-only"`, jadi build gagal bila modul ini diimpor oleh Client Component.
- URL dibangun dengan `new URL()` dan `searchParams`, bukan dengan penggabungan string.
- Batas waktu memakai `fetch(url, { signal: AbortSignal.timeout(3000) })`, sehingga permintaan dibatalkan setelah 3 detik dengan `TimeoutError`.
- Status diperiksa lewat `res.ok`. Bila nilainya false (429 atau 5xx), status dicatat dengan `console.error("cuaca: status", res.status)` dan fungsi mengembalikan `null`.
- Respons divalidasi dengan Zod (`SkemaCuaca.safeParse`). Bila format berubah, kejadian dicatat dan fungsi mengembalikan `null`; data mentah tidak pernah dipakai.
- `TimeoutError` dan `TypeError` (jaringan/DNS) ditangkap di `catch`, dicatat, lalu fungsi mengembalikan `null`.
- Kontrak fungsi: `Promise<Cuaca | null>`, dan fungsi tidak pernah melempar galat. Untuk `null`, Route Handler menjawab 503 Problem Details dan kartu suhu menampilkan kondisi sebagian.

### Keluaran curl `GET /api/v1/cuaca`

Kondisi normal:

```text
$ curl -i http://localhost:3000/api/v1/cuaca
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json

{"suhuC":30.8,"waktu":"2026-12-11T09:45"}
```

Kondisi gagal (`CUACA_API_URL` diubah sementara ke domain `.invalid`, server dijalankan ulang):

```text
$ curl -i http://localhost:3000/api/v1/cuaca
HTTP/1.1 503 Service Unavailable
content-type: application/problem+json

{"type":"about:blank","title":"Service Unavailable","status":503,
 "detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}

# log terminal npm run dev
cuaca: gagal TypeError
```

Setelah pengujian, `CUACA_API_URL` dikembalikan ke alamat asli.

## 2. Strategi Cache

### `next.config.ts`

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
```

### Tabel data

| Data | Jenis | Lokasi | Profil `cacheLife` | Tag | Fungsi pembatalan |
| --- | --- | --- | --- | --- | --- |
| Daftar item katalog (`daftarItemPublik`) | Bersama | `lib/layanan/item.ts` (`"use cache"`) | `hours` | `item` | `revalidateTag("item", "max")` setelah POST, PATCH, DELETE |
| Detail item publik (`itemPublik(id)`) | Bersama | `lib/layanan/item.ts` (`"use cache"`, `id` jadi bagian kunci) | `hours` | `item`, `item-{id}` | `revalidateTag("item", "max")` setelah mutasi |
| Suhu terkini (`ambilCuaca`) | Bersama, tetapi cepat usang | Server Component `KartuCuaca` di dalam `<Suspense>` | Tidak di-cache | — | — (`Cache-Control: no-store` di endpoint) |
| Data per pengguna (dasbor, preferensi; mulai Modul 10) | Per pengguna | Dibaca saat permintaan di dalam `<Suspense>` | Tidak di-cache | — | — |

### Pengamatan waktu "Data diambil pukul"

| Langkah | Tindakan | Waktu tampil | Judul item 1 |
| --- | --- | --- | --- |
| 1 | Buka `/katalog` | 09.41.07 WIB | Rerata Suhu |
| 2 | Muat ulang tiga kali | 09.41.07 WIB (tetap) | Rerata Suhu |
| 3 | `PATCH /api/v1/item/1` `{"title":"Rerata Suhu (diperbarui)"}` → 200, lalu muat ulang pertama | 09.41.07 WIB (stale) | Rerata Suhu |
| 4 | Muat ulang kedua | 09.43.52 WIB (baru) | Rerata Suhu (diperbarui) |

Langkah 3 menampilkan data lama karena profil `'max'` memakai stale-while-revalidate. Muat ulang itu sekaligus memicu pengambilan ulang di latar belakang, sehingga data baru muncul pada langkah 4.

## 3. Kondisi Antarmuka

Tangkapan layar disimpan di `docs/praktikum/bukti/modul-09/`:

| Kondisi | Berkas | Cara memunculkan |
| --- | --- | --- |
| Memuat (`loading.tsx` + fallback "Memuat suhu kampus…") | `bukti/modul-09/01-memuat.png` | DevTools Network throttling "Slow 4G", lalu muat ulang `/katalog` |
| Sebagian (cuaca gagal) | `bukti/modul-09/02-sebagian.png` | `CUACA_API_URL` ke domain `.invalid`. Katalog tetap tampil dengan pesan `role="status"`: "Data suhu kampus belum tersedia. Katalog tetap dapat digunakan." |
| Galat (`error.tsx`) | `bukti/modul-09/03-galat.png` | `throw new Error("uji error.tsx")` sementara di baris pertama `HalamanKatalog`, lalu dev overlay ditutup. Tampil "Katalog gagal dimuat" dengan tombol "Coba lagi". |

Setelah baris uji dihapus, tombol Coba lagi memanggil `retry()` dan katalog tampil normal. Semua perubahan sementara sudah dikembalikan.

## 4. Pengujian API

### Tabel endpoint x skenario x status

Status harapan diturunkan dari `docs/openapi.yaml`, bukan disalin dari keluaran handler.

| Endpoint | Skenario | Harapan | Hasil |
| --- | --- | --- | --- |
| `GET /api/v1/item` | Daftar berisi satu item | 200 | Lulus |
| `GET /api/v1/item` | Query `?kategori=Transport` di luar enum | 400 | Lulus |
| `POST /api/v1/item` | Masukan valid, header `Location`, `revalidateTag("item","max")` dipanggil | 201 | Lulus |
| `POST /api/v1/item` | JSON rusak | 400 | Lulus |
| `POST /api/v1/item` | `title` kosong | 422 | Lulus |
| `POST /api/v1/item` | `category` di luar pilihan | 422 | Lulus |
| `GET /api/v1/item/{id}` | Item ada | 200 | Lulus |
| `GET /api/v1/item/{id}` | Item tidak ada (999999) | 404 | Lulus |
| `PATCH /api/v1/item/{id}` | Ubah judul | 200 | Lulus |
| `PATCH /api/v1/item/{id}` | `title` kosong | 422 | Lulus |
| `DELETE /api/v1/item/{id}` | Hapus, lalu GET menjadi 404 | 204 → 404 | Lulus |
| `DELETE /api/v1/item/{id}` | Item tidak ada | 404 | Lulus |
| `GET /api/v1/cuaca` | Data tersedia (modul cuaca ditiru), `no-store` | 200 | Lulus |
| `GET /api/v1/cuaca` | Layanan gagal, `application/problem+json` | 503 | Lulus |
| `ambilCuaca()` | Respons valid | objek `Cuaca` | Lulus |
| `ambilCuaca()` | Layanan membalas 503 | `null` | Lulus |
| `ambilCuaca()` | Format respons berubah | `null` | Lulus |
| `ambilCuaca()` | Waktu tunggu habis (`TimeoutError`) | `null` | Lulus |

Totalnya enam endpoint, masing-masing dengan kasus berhasil dan galat, ditambah empat skenario layanan tiruan.

### Keluaran `npm run test:run`

```text
 RUN  v5.0.2 /prak-web/week-3

 ✓ tests/api/item.test.ts (6 tests)
 ✓ tests/api/item-id.test.ts (6 tests)
 ✓ tests/api/cuaca.test.ts (2 tests)
 ✓ tests/eksternal/cuaca.test.ts (4 tests)
stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila layanan membalas 503
cuaca: status 503
stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila format respons berubah
cuaca: format respons berubah
stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila waktu tunggu habis
cuaca: gagal TimeoutError

 Test Files  4 passed (4)
      Tests  18 passed (18)
```

Pesan `stderr` menunjukkan bahwa cabang kegagalan benar-benar dijalankan. Data basis data pengembangan tidak berubah setelah uji, karena uji memakai `produk_test` dari `.env.test` dan `fileParallelism: false`.

### Lint OpenAPI

```text
$ npx @redocly/cli lint docs/openapi.yaml
validating docs/openapi.yaml...
docs/openapi.yaml: validated in 41ms

Woohoo! Your API description is valid. 🎉
```

### Koleksi Postman

Koleksi Modul 8 diperbarui dengan folder `Cuaca` (200 dan 503) serta permintaan PATCH untuk pengamatan cache, lalu diekspor ke `docs/postman/smart-campus.postman_collection.json`.

### Uji mutasi

Status validasi pada `POST /api/v1/item` diubah sementara dari 422 menjadi 400:

```text
 FAIL  tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > judul kosong
AssertionError: expected 400 to be 422 // Object.is equality
 FAIL  tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > kategori di luar pilihan
AssertionError: expected 400 to be 422 // Object.is equality

 Test Files  1 failed | 3 passed (4)
      Tests  2 failed | 16 passed (18)
```

Setelah kode dikembalikan:

```text
 Test Files  4 passed (4)
      Tests  18 passed (18)
```

## 5. Keputusan Teknis

- Pemisahan data bersama dan per pengguna. Katalog item sama untuk semua pengunjung dan hanya berubah lewat API, jadi aman masuk cache bersama. Data per pengguna tidak pernah diberi `"use cache"`, karena entri cache bersama akan bocor ke pengunjung lain. Suhu juga tidak di-cache: nilainya berubah tiap 15 menit di sumbernya, dan bila di-cache, kegagalan layanan (`null`) berisiko ikut tersimpan dan ditayangkan berulang. Karena itu suhu dibaca saat permintaan di dalam `<Suspense>` sendiri, sehingga kerangka dan daftar item tidak menunggu layanan cuaca.
- Profil `hours`. Data item diperbarui jarang, hanya lewat admin/API. Profil `hours` (stale 5 menit, revalidate 1 jam, expire 1 hari) mengurangi kueri Prisma tanpa membuat data basi lama, karena setiap mutasi tetap membatalkan tag. Profil `minutes` akan menghasilkan kueri yang tidak perlu, sedangkan `days` membuat data tanpa mutasi API (misalnya perubahan langsung di DB) terlalu lama basi.
- `revalidateTag("item", "max")` dipilih, bukan `{ expire: 0 }`. Pemanggilannya dari Route Handler, jadi `updateTag` tidak tersedia. Pengamatan di Bagian 2 membuktikan perilakunya: satu muat ulang masih menampilkan data lama (09.41.07), lalu muat ulang berikutnya menampilkan data baru (09.43.52). Untuk katalog telemetri, keterlambatan satu permintaan dapat diterima dan pengunjung tidak pernah menunggu kueri. `{ expire: 0 }` baru dipakai bila datanya sensitif terhadap ketepatan, misalnya status ketersediaan yang dipakai untuk reservasi.
- Tag yang konsisten. `cacheTag("item")` dan `revalidateTag("item", ...)` memakai string yang sama persis (huruf kecil), karena tag peka huruf besar-kecil.
- Teknik tiruan:
  - `vi.stubGlobal("fetch", ...)` dipakai untuk menguji `ambilCuaca` pada empat skenario tanpa jaringan. Yang diuji adalah logika timeout, `res.ok`, dan Zod di dalam fungsi itu sendiri. `unstubGlobals: true` mengembalikan `fetch` asli sebelum setiap uji.
  - `vi.mock("@/lib/eksternal/cuaca")` dipakai untuk menguji Route Handler `/api/v1/cuaca`. Di sini yang diuji adalah pemetaan `Cuaca | null` ke 200/503, bukan perilaku jaringan, jadi seluruh modul diganti.
  - `vi.mock("next/cache")` dipakai karena `revalidateTag`, `cacheLife`, dan `cacheTag` butuh runtime Next.js. Tiruan ini juga memungkinkan pemeriksaan `toHaveBeenCalledWith("item", "max")` dan `not.toHaveBeenCalled()` pada kasus galat, dibantu `clearMocks` bawaan Vitest 5.
  - `vi.mock("server-only", () => ({}))` dipakai karena paket itu melempar galat di luar lingkungan server Next.js.
  - Uji tidak memanggil layanan asli karena hasilnya bergantung pada jaringan dan nilai suhu yang berubah, sehingga tidak deterministik, dan karena itu juga menghabiskan kuota layanan.

## 6. Kendala dan Penyelesaian

| Kendala | Penyebab | Penyelesaian |
| --- | --- | --- |
| `Failed to resolve import "@/lib/prisma"` saat Vitest | Alias `@/` belum dikenali Vite | Memasang `vite-tsconfig-paths` dan menambahkan `tsconfigPaths()` ke `plugins` |
| `This module cannot be imported from a Client Component module` di uji cuaca | `server-only` melempar galat di luar Next.js | `vi.mock("server-only", () => ({}))` di awal berkas uji |
| Peringatan blocking-route di `/katalog/[id]` setelah `cacheComponents: true` | Halaman detail membaca `params` di luar Suspense | Menambahkan `app/katalog/[id]/loading.tsx` |
| Katalog tidak berubah setelah PATCH | Baru dimuat ulang sekali (perilaku `'max'`) | Muat ulang dua kali, sesuai pengamatan di Bagian 2 |
| `.env.example` tidak ikut ter-commit | Pola `.env*` di `.gitignore` | Menambahkan `!.env.example` |
| Uji gagal acak `expected 404 to be 200` | Dua berkas uji saling menghapus data | `fileParallelism: false` di `vitest.config.mts` |

## 7. Catatan Pemanfaatan AI

| Alat | Perintah utama | Bagian yang digunakan | Cara verifikasi |
| --- | --- | --- | --- |
| Claude (Anthropic, Claude Opus 5.5) | "Susun Dokumen Teknis Modul 9 mengikuti kerangka bagian H, untuk produk Smart Campus di repo prak-web, lalu push ke main" | Struktur dan draf seluruh dokumen ini: tabel data cache, tabel skenario uji, penjelasan keputusan teknis, dan tabel kendala | Setiap status harapan dicocokkan manual dengan `docs/openapi.yaml`. Keluaran uji dicocokkan dengan menjalankan ulang `npm run test:run` dan `npx @redocly/cli lint docs/openapi.yaml`. Waktu pengamatan cache dicatat langsung dari halaman `/katalog`. Perilaku `revalidateTag 'max'` dan `updateTag` dicek ke dokumentasi Next.js `revalidateTag`. |
| Claude | "Jelaskan perbedaan vi.mock dan vi.stubGlobal untuk menguji ambilCuaca" | Rumusan poin teknik tiruan di Bagian 5 | Dibandingkan dengan Vitest Guide: Mocking, lalu dibuktikan lewat uji mutasi (uji gagal saat kode dirusak, lulus saat dikembalikan) |

Semua kode uji dan konfigurasi dapat saya jelaskan baris per baris, termasuk asal nilai harapan dari `openapi.yaml`.
