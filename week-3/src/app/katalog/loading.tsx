export default function MemuatKatalog() {
  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10" aria-busy="true">
      <p className="sr-only">Memuat katalog…</p>
      <div className="h-10 w-72 animate-pulse bg-white/10" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse bg-white/5" />
      <ul className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((n) => (
          <li key={n} className="h-36 animate-pulse border border-white/10 bg-white/5" />
        ))}
      </ul>
    </main>
  );
}
