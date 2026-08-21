import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/** USERS */
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(), // "admin" | "wd2"
  division: text("division"), // null untuk wd2 (lintas divisi); wajib untuk admin
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

/** INVENTARIS */
export const inventory = sqliteTable("inventory", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemCode: text("item_code").notNull().unique(),
  name: text("name").notNull(),
  division: text("division").notNull(),
  location: text("location").default(""),
  condition: text("condition").default("Baik"), // Baik/Rusak/Perlu Upgrade
  conditionNote: text("condition_note").default(""), // keterangan kondisi saat ini, diisi admin, tampil di katalog publik
  quantity: integer("quantity").notNull().default(1),
  unitPrice: integer("unit_price").notNull().default(0), // rupiah
  acquiredAt: text("acquired_at"), // ISO date string
  imagePath: text("image_path"), // path relatif di /public, mis. /uploads/inventory/xxx.jpg
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(true), // tampil di /katalog publik?
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

/** GALERI FOTO INVENTARIS (banyak foto per barang; inventory.imagePath = cover/thumbnail) */
export const inventoryPhotos = sqliteTable("inventory_photos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemId: integer("item_id").notNull(),
  path: text("path").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

/** MAINTENANCE & UPGRADE (tiket) */
export const tickets = sqliteTable("tickets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemId: integer("item_id").notNull(), // FK ke inventory.id (tanpa constraint di sqlite-core)
  type: text("type").notNull(), // "MAINTENANCE" | "UPGRADE"
  title: text("title").notNull(),
  description: text("description").default(""),
  status: text("status").notNull().default("OPEN"), // OPEN/IN_PROGRESS/DONE/CANCELED
  cost: integer("cost").notNull().default(0),
  division: text("division").default(""), // salinan divisi item saat dibuat, untuk scoping cepat
  proposalId: integer("proposal_id"), // FK ke proposals.id, null jika belum diajukan
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

/** SURAT AJUAN (proposal ke WD2) */
export const proposals = sqliteTable("proposals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  number: text("number").notNull().unique(), // nomor surat, mis. AJU/IT/2026/001
  title: text("title").notNull(),
  division: text("division").notNull(),
  note: text("note").default(""), // narasi/alasan pengajuan
  status: text("status").notNull().default("DRAFT"), // DRAFT/SUBMITTED/APPROVED/REJECTED
  totalCost: integer("total_cost").notNull().default(0),
  createdBy: integer("created_by").notNull(), // FK users.id
  submittedAt: text("submitted_at"),
  decidedBy: integer("decided_by"), // FK users.id (WD2)
  decisionNote: text("decision_note").default(""),
  decidedAt: text("decided_at"),
  wd2SeenAt: text("wd2_seen_at"), // kapan WD2 terakhir lihat ajuan ini (untuk notifikasi)
  creatorSeenAt: text("creator_seen_at"), // kapan pembuat ajuan lihat keputusan WD2 (untuk notifikasi)
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

/** MONITORING LOG (lama, dipertahankan agar data historis tidak hilang — tidak dipakai lagi) */
export const monitorLogs = sqliteTable("monitor_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  itemId: integer("item_id").notNull(), // optional: null jika host bebas → ubah sesuai kebutuhan
  division: text("division").default(""), // salinan divisi item saat log dibuat, untuk scoping
  status: text("status").notNull().default("UP"), // UP/DOWN/WARN
  metric: text("metric").default(""), // JSON kecil/teks: {cpu:20, mem:40}
  note: text("note").default(""),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

/** LOG AKTIVITAS OTOMATIS — dicatat sistem sendiri dari kegiatan inventaris/maintenance/ajuan,
 *  bukan input manual, supaya halaman Monitoring jadi riwayat kegiatan yang bisa dipercaya. */
export const activityLogs = sqliteTable("activity_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  division: text("division").notNull(),
  entityType: text("entity_type").notNull(), // INVENTORY | TICKET | PROPOSAL
  entityId: integer("entity_id"),
  action: text("action").notNull(), // CREATED | UPDATED | DELETED | STATUS_CHANGED | SUBMITTED | DECIDED
  message: text("message").notNull(),
  actorId: integer("actor_id"),
  actorName: text("actor_name").default(""),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});
