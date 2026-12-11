import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { listItem } from "../lib/data";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

async function main() {
  await prisma.item.deleteMany();
  for (const { id: _id, ...data } of listItem) {
    await prisma.item.create({ data: { ...data, image: data.image || null } });
  }
  console.log("seed: %d item", listItem.length);
}
main().finally(() => prisma.$disconnect());
