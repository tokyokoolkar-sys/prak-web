import { revalidateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "lib/prisma";
import { problem } from "lib/api/problem";
import { skemaId, skemaItemPatch } from "lib/skema";

type Ctx = { params: Promise<{ id: string }> };

const tidakAda = () => problem(404, "Not Found", { detail: "Item tidak ditemukan." });
const idSalah = () => problem(400, "Bad Request", { detail: "ID item tidak valid." });

export async function GET(_req: Request, { params }: Ctx) {
  const id = skemaId.safeParse((await params).id);
  if (!id.success) return idSalah();
  const item = await prisma.item.findUnique({ where: { id: id.data } });
  if (!item) return tidakAda();
  return Response.json(item);
}

export async function PATCH(req: Request, { params }: Ctx) {
  const id = skemaId.safeParse((await params).id);
  if (!id.success) return idSalah();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return problem(400, "Bad Request", { detail: "Badan permintaan bukan JSON yang valid." });
  }
  const hasil = skemaItemPatch.safeParse(body);
  if (!hasil.success) {
    return problem(422, "Unprocessable Content", {
      detail: "Data item tidak valid.",
      errors: z.flattenError(hasil.error).fieldErrors,
    });
  }
  const { count } = await prisma.item.updateMany({ where: { id: id.data }, data: hasil.data });
  if (count === 0) return tidakAda();
  revalidateTag("item", "max");
  return Response.json(await prisma.item.findUnique({ where: { id: id.data } }));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = skemaId.safeParse((await params).id);
  if (!id.success) return idSalah();
  const { count } = await prisma.item.deleteMany({ where: { id: id.data } });
  if (count === 0) return tidakAda();
  revalidateTag("item", "max");
  return new Response(null, { status: 204 });
}
