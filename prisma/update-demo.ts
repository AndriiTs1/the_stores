import "dotenv/config";
import { databaseOperationRefusal } from "./database-environment-guard";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { syncDemoCatalog } from "./demo-catalog";
import { demoPhotos, demoProductImages } from "./demo-photos";
import { DEMO_SLUG, demoStoreTexts } from "./demo-store";

/**
 * Brings the demo store's texts (name, message bar, banner), its products' photos (with their credits), sellers, lines,
 * former prices and second-hand items (prisma/demo-catalog.ts) up to date in place: updates only, nothing deleted or recreated, restricted to the approved development database.
 *   npm run db:update-demo     (DATABASE_URL = the target database)
 */
const refusal = databaseOperationRefusal(
  process.env,
  "development",
);

if (refusal) {
  console.error(refusal);
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "").hostname;
  const { count } = await db.store.updateMany({ where: { slug: DEMO_SLUG }, data: demoStoreTexts });
  if (!count) {
    console.log(`No "${DEMO_SLUG}" store on ${host}: nothing changed.`);
    return;
  }
  let photos = 0;
  for (const slug of Object.keys(demoPhotos)) {
    const data = demoProductImages(slug);
    photos += (await db.product.updateMany({ where: { slug, store: { slug: DEMO_SLUG } }, data })).count;
  }
  const store = await db.store.findUniqueOrThrow({ where: { slug: DEMO_SLUG } });
  const synced = await syncDemoCatalog(db, store.id, store.name);
  console.log(
    `Demo store updated on ${host} (photos of ${photos} products; ${synced.house} house products, ${synced.preloved} second-hand items).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
