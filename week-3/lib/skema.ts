import { z } from "zod";

export const KATEGORI = ["Energy", "Environment", "Campus"] as const;

export const skemaItem = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(120),
  category: z.enum(KATEGORI),
  description: z.string().trim().min(1, "Deskripsi wajib diisi").max(500),
  image: z.string().url().nullish(),
  availability: z.boolean().default(true),
});

export const skemaItemPatch = skemaItem.partial();

export const skemaQueryDaftar = z.object({
  category: z.enum(KATEGORI).optional(),
});

export const skemaId = z.coerce.number().int().positive();

export type MasukanItem = z.infer<typeof skemaItem>;
