"use client"; // batas galat wajib Client Component

import { useEffect } from "react";

export default function GalatKatalog({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("galat katalog", error.digest);
  }, [error]);

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10" role="alert">
      <h1 className="text-2xl font-bold text-white">Katalog gagal dimuat</h1>
      <p className="mt-2 text-zinc-400">Periksa koneksi Anda, lalu coba lagi.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 border border-white/30 px-4 py-2 font-mono text-xs uppercase text-white hover:bg-white/10"
      >
        Coba lagi
      </button>
    </main>
  );
}
