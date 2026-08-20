import { db, schema } from "../src/db";
import { eq } from "drizzle-orm";
import { hashPassword } from "../src/lib/password";

async function main() {
  const { inventory, users } = schema;

  const sampleUsers = [
    {
      username: "admin_it",
      password: "admin123",
      name: "Admin Divisi IT",
      role: "admin" as const,
      division: "IT",
    },
    {
      username: "admin_dokpub",
      password: "admin123",
      name: "Admin Dokumentasi & Publikasi",
      role: "admin" as const,
      division: "Dokumentasi dan Publikasi",
    },
    {
      username: "wd2",
      password: "wd2123",
      name: "Wakil Dekan 2 Fakultas Teknik",
      role: "wd2" as const,
      division: null,
    },
  ];
  for (const u of sampleUsers) {
    const exists = db.select().from(users).where(eq(users.username, u.username)).get();
    if (!exists) {
      db.insert(users)
        .values({
          username: u.username,
          passwordHash: hashPassword(u.password),
          name: u.name,
          role: u.role,
          division: u.division,
        })
        .run();
    }
  }

  const sample = [
    {
      itemCode: "INV-001",
      name: "Laptop A",
      division: "IT",
      location: "Gudang 1",
      condition: "Baik",
      quantity: 10,
      unitPrice: 12000000,
      acquiredAt: "2023-01-10",
    },
    {
      itemCode: "INV-002",
      name: "Printer B",
      division: "Dokumentasi dan Publikasi",
      location: "Ruang Dokpub",
      condition: "Perlu Upgrade",
      quantity: 3,
      unitPrice: 2500000,
      acquiredAt: "2022-11-05",
    },
  ];
  for (const s of sample) {
    const exists = db
      .select()
      .from(inventory)
      .where(eq(inventory.itemCode, s.itemCode))
      .get();
    if (!exists) db.insert(inventory).values(s).run();
  }

  console.log("seed done");
  console.log("Login default:");
  for (const u of sampleUsers) {
    console.log(`  ${u.username} / ${u.password} (${u.role}${u.division ? ", " + u.division : ""})`);
  }
}
main();
