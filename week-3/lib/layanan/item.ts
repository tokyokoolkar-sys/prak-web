import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "lib/prisma";

// Data bersama: sama untuk semua pengunjung dan jarang berubah
export async function daftarItemPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("item");
  const items = await prisma.item.findMany({ orderBy: { id: "asc" } });
  return { items, diambilPada: new Date().toISOString() };
}

export async function itemPublik(id: number) {
  "use cache";
  cacheLife("hours");
  cacheTag("item", `item-${id}`);
  return prisma.item.findUnique({ where: { id } });
}
