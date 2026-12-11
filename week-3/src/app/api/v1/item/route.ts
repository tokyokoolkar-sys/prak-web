import { revalidateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "lib/prisma";
import { problem } from "lib/api/problem";
import { skemaItem, skemaQueryDaftar } from "lib/skema";

export async function GET(req: Request) {
  const q = skemaQueryDaftar.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!q.success) {
    return problem(400, "Bad Request", {
      detail: "Parameter query tidak valid.",
      errors: z.flattenError(q.error).fieldErrors,
    });
  }
  const data = await prisma.item.findMany({
    where: q.data.category ? { category: q.data.category } : {},
    orderBy: { id: "asc" },
  });
  return Response.json({ data });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return problem(400, "Bad Request", { detail: "Badan permintaan bukan JSON yang valid." });
  }
  const hasil = skemaItem.safeParse(body);
  if (!hasil.success) {
    return problem(422, "Unprocessable Content", {
      detail: "Data item tidak valid.",
      errors: z.flattenError(hasil.error).fieldErrors,
    });
  }
  const item = await prisma.item.create({ data: hasil.data });
  revalidateTag("item", "max");
  return Response.json(item, {
    status: 201,
    headers: { Location: `/api/v1/item/${item.id}` },
  });
}
