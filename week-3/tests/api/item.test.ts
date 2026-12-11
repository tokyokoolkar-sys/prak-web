import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { GET, POST } from "@/app/api/v1/item/route";
import { prisma } from "lib/prisma";

const URL_ITEM = "http://localhost/api/v1/item";
const kirim = (body: string) =>
  POST(new Request(URL_ITEM, {
    method: "POST", body, headers: { "Content-Type": "application/json" },
  }));

const baru = {
  title: "Sensor Kelembapan Lab", category: "Environment",
  description: "Data uji sintetis.", availability: true,
};

beforeEach(async () => {
  await prisma.item.deleteMany();
  await prisma.item.create({ data: {
    title: "Status AC", category: "Energy",
    description: "Data uji sintetis.", availability: true } });
});

describe("GET dan POST /api/v1/item", () => {
  it("GET 200 berisi satu item", async () => {
    const res = await GET(new Request(URL_ITEM));
    expect(res.status).toBe(200);
    expect((await res.json()).data).toHaveLength(1);
  });

  it("GET 400 untuk category di luar enum", async () => {
    const res = await GET(new Request(`${URL_ITEM}?category=Transport`));
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("POST 201, header Location, dan cache ditandai basi", async () => {
    const res = await kirim(JSON.stringify(baru));
    expect(res.status).toBe(201);
    expect(res.headers.get("Location")).toMatch(/\/api\/v1\/item\/\d+$/);
    expect(revalidateTag).toHaveBeenCalledWith("item", "max");
  });
});

describe("POST /api/v1/item menolak masukan salah", () => {
  it.each([
    ["JSON rusak", "{rusak", 400],
    ["judul kosong", JSON.stringify({ ...baru, title: "" }), 422],
    ["kategori di luar pilihan", JSON.stringify({ ...baru, category: "Transport" }), 422],
  ])("%s", async (_nama, body, status) => {
    const res = await kirim(body);
    expect(res.status).toBe(status);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
