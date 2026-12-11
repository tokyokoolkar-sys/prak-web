import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { DELETE, GET, PATCH } from "@/app/api/v1/item/[id]/route";
import { prisma } from "lib/prisma";

const req = (id: string, init?: RequestInit) =>
  new Request(`http://localhost/api/v1/item/${id}`, init);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (body: unknown): RequestInit => ({
  method: "PATCH", headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

let id = "";
beforeEach(async () => {
  await prisma.item.deleteMany();
  const item = await prisma.item.create({ data: {
    title: "Status Lampu", category: "Campus",
    description: "Data uji sintetis.", availability: true } });
  id = String(item.id);
});

describe("/api/v1/item/{id}", () => {
  it("GET 200 untuk item yang ada", async () => {
    expect((await GET(req(id), ctx(id))).status).toBe(200);
  });

  it("GET 404 untuk item yang tidak ada", async () => {
    const res = await GET(req("999999"), ctx("999999"));
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("PATCH 200 mengubah judul dan menandai cache basi", async () => {
    const res = await PATCH(req(id, json({ title: "Status Lampu (diperbarui)" })), ctx(id));
    expect(res.status).toBe(200);
    expect((await res.json()).title).toBe("Status Lampu (diperbarui)");
    expect(revalidateTag).toHaveBeenCalledWith("item", "max");
  });

  it("PATCH 422 untuk judul kosong", async () => {
    expect((await PATCH(req(id, json({ title: "" })), ctx(id))).status).toBe(422);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE 204, lalu GET 404", async () => {
    expect((await DELETE(req(id, { method: "DELETE" }), ctx(id))).status).toBe(204);
    expect((await GET(req(id), ctx(id))).status).toBe(404);
  });

  it("DELETE 404 untuk item yang tidak ada", async () => {
    expect((await DELETE(req("999999", { method: "DELETE" }), ctx("999999"))).status).toBe(404);
  });
});
