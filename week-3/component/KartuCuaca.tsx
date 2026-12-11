import { ambilCuaca } from "lib/eksternal/cuaca";

// Server Component: berjalan saat permintaan, tidak di-cache
export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();
  if (!cuaca) {
    return (
      <p
        role="status"
        className="border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-200"
      >
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }
  return (
    <p className="border border-white/10 bg-[#07070a] p-3 font-mono text-xs text-zinc-300">
      Suhu di sekitar kampus: <strong className="text-white">{cuaca.suhuC} °C</strong>{" "}
      (data pukul {cuaca.waktu.slice(11)} WIB, sumber Open-Meteo)
    </p>
  );
}
