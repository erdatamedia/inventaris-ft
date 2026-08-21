import { Hono } from "hono";
import { handle } from "hono/vercel";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Context } from "hono";
import { db, schema } from "@/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/password";
import { checkLoginLock, clearLoginFailures, recordLoginFailure } from "@/lib/rate-limit";
import {
  createSessionToken,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session";
import { promises as fs } from "node:fs";
import path from "node:path";

export const runtime = "nodejs";

const app = new Hono().basePath("/api");

/* =========================
 * AUTH HELPERS
 * ========================= */
function getAuth(c: Context): SessionPayload | null {
  const token = getCookie(c, SESSION_COOKIE);
  return verifySessionToken(token);
}

function requireAuth(c: Context): SessionPayload {
  const auth = getAuth(c);
  if (!auth) throw new HttpError(401, "Belum login");
  return auth;
}

function requireAdmin(c: Context): SessionPayload {
  const auth = requireAuth(c);
  if (auth.role !== "admin") throw new HttpError(403, "Hanya admin divisi");
  return auth;
}

function requireWd2(c: Context): SessionPayload {
  const auth = requireAuth(c);
  if (auth.role !== "wd2") throw new HttpError(403, "Hanya WD2");
  return auth;
}

class HttpError extends Error {
  constructor(public status: 401 | 403 | 404 | 400 | 429, message: string) {
    super(message);
  }
}

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.message }, err.status);
  }
  if (err instanceof z.ZodError) {
    return c.json({ error: "Data tidak valid", details: err.issues }, 400);
  }
  console.error(err);
  return c.json({ error: "Internal error" }, 500);
});

/* Health */
app.get("/health", (c) => c.json({ ok: true, at: new Date().toISOString() }));

/* =========================
 * LOG AKTIVITAS (otomatis, dicatat sistem sendiri — lihat monitoring-client.tsx)
 * ========================= */
function logActivity(params: {
  division: string;
  entityType: "INVENTORY" | "TICKET" | "PROPOSAL";
  entityId?: number;
  action: string;
  message: string;
  actorId: number;
}) {
  const { activityLogs, users } = schema;
  const actor = db.select({ name: users.name }).from(users).where(eq(users.id, params.actorId)).get();
  db.insert(activityLogs)
    .values({
      division: params.division,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      message: params.message,
      actorId: params.actorId,
      actorName: actor?.name ?? "",
    })
    .run();
}

/* =========================
 * AUTH
 * ========================= */
app.post("/auth/login", async (c) => {
  const body = await c.req.json();
  const shape = z.object({
    username: z.string().min(1),
    password: z.string().min(1),
  });
  const { username, password } = shape.parse(body);
  const key = username.toLowerCase();

  const lock = checkLoginLock(key);
  if (lock.locked) {
    const minutes = Math.max(1, Math.ceil((lock.retryAfterMs ?? 0) / 60000));
    throw new HttpError(429, `Terlalu banyak percobaan gagal. Coba lagi dalam ${minutes} menit.`);
  }

  const { users } = schema;
  const user = db.select().from(users).where(eq(users.username, username)).get();
  if (!user || !verifyPassword(password, user.passwordHash)) {
    recordLoginFailure(key);
    return c.json({ error: "Username atau password salah" }, 401);
  }
  clearLoginFailures(key);
  const token = createSessionToken({
    userId: user.id,
    role: user.role as "admin" | "wd2",
    division: user.division,
  });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return c.json({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    division: user.division,
  });
});

app.post("/auth/logout", (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

app.get("/auth/me", (c) => {
  const auth = getAuth(c);
  if (!auth) return c.json({ error: "Belum login" }, 401);
  const { users } = schema;
  const user = db.select().from(users).where(eq(users.id, auth.userId)).get();
  if (!user) return c.json({ error: "Belum login" }, 401);
  return c.json({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    division: user.division,
  });
});

// Ganti password sendiri (semua peran)
app.post("/auth/change-password", async (c) => {
  const auth = requireAuth(c);
  const body = await c.req.json();
  const shape = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6, "Password baru minimal 6 karakter"),
  });
  const { currentPassword, newPassword } = shape.parse(body);
  const { users } = schema;
  const user = db.select().from(users).where(eq(users.id, auth.userId)).get();
  if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
    throw new HttpError(400, "Password saat ini salah");
  }
  db.update(users)
    .set({ passwordHash: hashPassword(newPassword) })
    .where(eq(users.id, auth.userId))
    .run();
  return c.json({ ok: true });
});

/* =========================
 * MANAJEMEN USER (khusus WD2)
 * WD2 mengelola akun admin divisi — relevan saat sistem diperluas
 * ke divisi/prodi baru.
 * ========================= */
app.get("/users", (c) => {
  requireWd2(c);
  const { users } = schema;
  const list = db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      division: users.division,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.division), asc(users.username))
    .all();
  return c.json({ items: list });
});

app.post("/users", async (c) => {
  requireWd2(c);
  const body = await c.req.json();
  const shape = z.object({
    username: z.string().min(3),
    password: z.string().min(6, "Password minimal 6 karakter"),
    name: z.string().min(1),
    division: z.string().min(1),
  });
  const data = shape.parse(body);
  const { users } = schema;
  const exists = db.select().from(users).where(eq(users.username, data.username)).get();
  if (exists) throw new HttpError(400, "Username sudah dipakai");
  const res = db
    .insert(users)
    .values({
      username: data.username,
      passwordHash: hashPassword(data.password),
      name: data.name,
      role: "admin",
      division: data.division,
    })
    .returning({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role,
      division: users.division,
      createdAt: users.createdAt,
    })
    .get();
  return c.json(res, 201);
});

app.post("/users/:id/reset-password", async (c) => {
  requireWd2(c);
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  const shape = z.object({ newPassword: z.string().min(6, "Password minimal 6 karakter") });
  const { newPassword } = shape.parse(body);
  const { users } = schema;
  const existing = db.select().from(users).where(eq(users.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  db.update(users).set({ passwordHash: hashPassword(newPassword) }).where(eq(users.id, id)).run();
  return c.json({ ok: true });
});

/* =========================
 * INVENTARIS
 * ========================= */
// List items (+ filter & pagination)
app.get("/inventory/items", (c) => {
  const auth = requireAuth(c);
  const q = (c.req.query("q") || "").toLowerCase();
  let division = (c.req.query("division") || "").toLowerCase();
  // admin divisi hanya boleh lihat divisinya sendiri
  if (auth.role === "admin" && auth.division) division = auth.division.toLowerCase();

  const page = Math.max(parseInt(c.req.query("page") || "1", 10), 1);
  const pageSize = Math.min(
    Math.max(parseInt(c.req.query("pageSize") || "20", 10), 1),
    100
  );
  const { inventory } = schema;

  const where = and(
    q
      ? sql`lower(${inventory.name}) like ${"%" + q + "%"} or lower(${
          inventory.itemCode
        }) like ${"%" + q + "%"}`
      : undefined,
    division ? sql`lower(${inventory.division}) = ${division}` : undefined
  );

  const total =
    db
      .select({ count: sql<number>`count(*)` })
      .from(inventory)
      .where(where)
      .get()?.count ?? 0;

  const items = db
    .select()
    .from(inventory)
    .where(where)
    .orderBy(desc(inventory.updatedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();

  return c.json({ page, pageSize, total, items });
});

// Create item (admin only, dibatasi divisi sendiri)
// Kode inventaris SOP: INV/{KodeDivisi}/{Tahun}/{Urut} — dibuat otomatis, bukan input manual,
// supaya format selalu konsisten dan jelas membedakan barang tiap divisi.
function generateItemCode(division: string) {
  const { inventory } = schema;
  const year = new Date().getFullYear();
  const code = divisionCode(division);
  const prefix = `INV/${code}/${year}/`;
  const countThisYear =
    db
      .select({ count: sql<number>`count(*)` })
      .from(inventory)
      .where(sql`${inventory.itemCode} like ${prefix + "%"}`)
      .get()?.count ?? 0;
  const seq = String(countThisYear + 1).padStart(3, "0");
  return `${prefix}${seq}`;
}

app.post("/inventory/items", async (c) => {
  const auth = requireAdmin(c);
  const body = await c.req.json();
  const shape = z.object({
    name: z.string().min(1),
    division: z.string().min(1),
    location: z.string().optional().default(""),
    condition: z.string().optional().default("Baik"),
    conditionNote: z.string().optional().default(""),
    quantity: z.number().int().min(0).default(1),
    unitPrice: z.number().int().min(0).default(0),
    acquiredAt: z.string().optional(), // ISO date
    isPublic: z.boolean().optional().default(true),
  });
  const data = shape.parse(body);
  if (auth.division && data.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh menambah item divisi sendiri`);
  }
  const { inventory } = schema;
  const itemCode = generateItemCode(data.division);
  const res = db.insert(inventory).values({ ...data, itemCode }).returning().get();
  logActivity({
    division: data.division,
    entityType: "INVENTORY",
    entityId: res.id,
    action: "CREATED",
    message: `Menambahkan item ${itemCode} — ${data.name}`,
    actorId: auth.userId,
  });
  return c.json(res, 201);
});

// Get detail item
app.get("/inventory/items/:id", (c) => {
  const auth = requireAuth(c);
  const id = Number(c.req.param("id"));
  const { inventory, inventoryPhotos } = schema;
  const item = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!item) return c.json({ error: "Not found" }, 404);
  if (auth.role === "admin" && auth.division && item.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh melihat item divisi sendiri`);
  }
  const photos = db
    .select()
    .from(inventoryPhotos)
    .where(eq(inventoryPhotos.itemId, id))
    .orderBy(asc(inventoryPhotos.sortOrder))
    .all();
  return c.json({ ...item, photos });
});

// Update item (admin only, dibatasi divisi sendiri)
app.patch("/inventory/items/:id", async (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  const shape = z.object({
    name: z.string().optional(),
    division: z.string().optional(),
    location: z.string().optional(),
    condition: z.string().optional(),
    conditionNote: z.string().optional(),
    quantity: z.number().int().min(0).optional(),
    unitPrice: z.number().int().min(0).optional(),
    acquiredAt: z.string().optional(),
    isPublic: z.boolean().optional(),
  });
  const data = shape.parse(body);
  const { inventory } = schema;
  const existing = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh mengubah item divisi sendiri`);
  }
  const res = db
    .update(inventory)
    .set({ ...data, updatedAt: new Date().toISOString() })
    .where(eq(inventory.id, id))
    .returning()
    .get();

  if (data.condition && data.condition !== existing.condition) {
    logActivity({
      division: res.division,
      entityType: "INVENTORY",
      entityId: id,
      action: "CONDITION_CHANGED",
      message: `Kondisi ${res.itemCode} — ${res.name} diubah dari "${existing.condition}" ke "${data.condition}"`,
      actorId: auth.userId,
    });
  } else {
    logActivity({
      division: res.division,
      entityType: "INVENTORY",
      entityId: id,
      action: "UPDATED",
      message: `Memperbarui data item ${res.itemCode} — ${res.name}`,
      actorId: auth.userId,
    });
  }

  return c.json(res);
});

// Delete item (admin only, dibatasi divisi sendiri)
app.delete("/inventory/items/:id", async (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const { inventory, tickets, proposals, inventoryPhotos } = schema;
  const existing = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh menghapus item divisi sendiri`);
  }

  const relatedTickets = db.select().from(tickets).where(eq(tickets.itemId, id)).all();
  const linkedToProposal = relatedTickets.find((t) => t.proposalId != null);
  if (linkedToProposal) {
    const proposal = db
      .select()
      .from(proposals)
      .where(eq(proposals.id, linkedToProposal.proposalId!))
      .get();
    throw new HttpError(
      400,
      `Item ini memiliki riwayat ajuan resmi (${
        proposal?.number ?? "#" + linkedToProposal.proposalId
      }) dan tidak dapat dihapus.`
    );
  }
  if (relatedTickets.length > 0) {
    db.delete(tickets).where(eq(tickets.itemId, id)).run();
  }

  const galleryPhotos = db
    .select()
    .from(inventoryPhotos)
    .where(eq(inventoryPhotos.itemId, id))
    .all();
  for (const photo of galleryPhotos) {
    await deleteImageFile(photo.path);
  }
  db.delete(inventoryPhotos).where(eq(inventoryPhotos.itemId, id)).run();

  const r = db.delete(inventory).where(eq(inventory.id, id)).run();
  logActivity({
    division: existing.division,
    entityType: "INVENTORY",
    entityId: id,
    action: "DELETED",
    message: `Menghapus item ${existing.itemCode} — ${existing.name}`,
    actorId: auth.userId,
  });
  return c.json({ ok: true, changes: r.changes });
});

// Foto disimpan di luar /public dan di-serve lewat route API di bawah (bukan static file
// Next.js) — build production Next.js men-snapshot isi /public saat build, sehingga file
// yang ditambahkan setelah server jalan (mis. upload user) tidak pernah ditemukan dan selalu
// 404. Menyajikannya lewat route handler dinamis menghindari masalah itu sepenuhnya.
const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads", "inventory");
const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const IMAGE_CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function deleteImageFile(imagePath: string | null) {
  if (!imagePath) return;
  const filename = path.basename(imagePath);
  const abs = path.join(UPLOAD_DIR, filename);
  await fs.unlink(abs).catch(() => {});
}

// Serve foto (publik, dibaca dari disk per-request)
app.get("/uploads/inventory/:filename", async (c) => {
  const filename = c.req.param("filename");
  if (!/^[a-zA-Z0-9_.-]+$/.test(filename)) return c.json({ error: "Not found" }, 404);
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const contentType = IMAGE_CONTENT_TYPES[ext];
  if (!contentType) return c.json({ error: "Not found" }, 404);
  try {
    const buf = await fs.readFile(path.join(UPLOAD_DIR, filename));
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return c.json({ error: "Not found" }, 404);
  }
});

async function itemWithPhotos(id: number) {
  const { inventory, inventoryPhotos } = schema;
  const item = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!item) return null;
  const photos = db
    .select()
    .from(inventoryPhotos)
    .where(eq(inventoryPhotos.itemId, id))
    .orderBy(asc(inventoryPhotos.sortOrder))
    .all();
  return { ...item, photos };
}

// Upload satu atau lebih foto ke galeri item (admin only, dibatasi divisi sendiri)
app.post("/inventory/items/:id/photos", async (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const { inventory, inventoryPhotos } = schema;
  const existing = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh mengubah item divisi sendiri`);
  }

  const body = await c.req.parseBody({ all: true });
  const raw = body["photos"];
  const files = (Array.isArray(raw) ? raw : [raw]).filter(
    (f): f is File => f instanceof File
  );
  if (files.length === 0) throw new HttpError(400, "File foto wajib diupload");
  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES[file.type]) {
      throw new HttpError(400, "Format foto harus JPG, PNG, atau WEBP");
    }
    if (file.size > MAX_IMAGE_BYTES) throw new HttpError(400, "Ukuran tiap foto maksimal 5MB");
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const safeCode = existing.itemCode.replace(/[^a-zA-Z0-9-_]/g, "_");
  const maxOrder =
    db
      .select({ max: sql<number | null>`max(${inventoryPhotos.sortOrder})` })
      .from(inventoryPhotos)
      .where(eq(inventoryPhotos.itemId, id))
      .get()?.max ?? -1;

  let nextOrder = maxOrder + 1;
  let firstNewPath: string | null = null;
  for (const file of files) {
    const ext = ALLOWED_IMAGE_TYPES[file.type];
    const filename = `${safeCode}-${Date.now()}-${nextOrder}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(path.join(UPLOAD_DIR, filename), buffer);
    const photoPath = `/api/uploads/inventory/${filename}`;
    db.insert(inventoryPhotos).values({ itemId: id, path: photoPath, sortOrder: nextOrder }).run();
    if (!firstNewPath) firstNewPath = photoPath;
    nextOrder++;
  }

  if (!existing.imagePath && firstNewPath) {
    db.update(inventory)
      .set({ imagePath: firstNewPath, updatedAt: new Date().toISOString() })
      .where(eq(inventory.id, id))
      .run();
  }

  return c.json(await itemWithPhotos(id));
});

// Hapus satu foto dari galeri (admin only, dibatasi divisi sendiri)
app.delete("/inventory/items/:id/photos/:photoId", async (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const photoId = Number(c.req.param("photoId"));
  const { inventory, inventoryPhotos } = schema;
  const existing = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh mengubah item divisi sendiri`);
  }
  const photo = db
    .select()
    .from(inventoryPhotos)
    .where(and(eq(inventoryPhotos.id, photoId), eq(inventoryPhotos.itemId, id)))
    .get();
  if (!photo) return c.json({ error: "Not found" }, 404);

  await deleteImageFile(photo.path);
  db.delete(inventoryPhotos).where(eq(inventoryPhotos.id, photoId)).run();

  if (existing.imagePath === photo.path) {
    const next = db
      .select()
      .from(inventoryPhotos)
      .where(eq(inventoryPhotos.itemId, id))
      .orderBy(asc(inventoryPhotos.sortOrder))
      .get();
    db.update(inventory)
      .set({ imagePath: next?.path ?? null, updatedAt: new Date().toISOString() })
      .where(eq(inventory.id, id))
      .run();
  }

  return c.json(await itemWithPhotos(id));
});

// Jadikan salah satu foto galeri sebagai cover/thumbnail (admin only, dibatasi divisi sendiri)
app.patch("/inventory/items/:id/photos/:photoId/cover", async (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const photoId = Number(c.req.param("photoId"));
  const { inventory, inventoryPhotos } = schema;
  const existing = db.select().from(inventory).where(eq(inventory.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh mengubah item divisi sendiri`);
  }
  const photo = db
    .select()
    .from(inventoryPhotos)
    .where(and(eq(inventoryPhotos.id, photoId), eq(inventoryPhotos.itemId, id)))
    .get();
  if (!photo) return c.json({ error: "Not found" }, 404);

  db.update(inventory)
    .set({ imagePath: photo.path, updatedAt: new Date().toISOString() })
    .where(eq(inventory.id, id))
    .run();

  return c.json(await itemWithPhotos(id));
});

// Summary KPI
app.get("/inventory/summary", (c) => {
  const auth = requireAuth(c);
  const { inventory } = schema;
  const scope = auth.role === "admin" && auth.division ? eq(inventory.division, auth.division) : undefined;

  const totalItems =
    db
      .select({ count: sql<number>`count(*)` })
      .from(inventory)
      .where(scope)
      .get()?.count ?? 0;
  const grandTotal =
    db
      .select({
        total: sql<number>`coalesce(sum(${inventory.quantity}*${inventory.unitPrice}),0)`,
      })
      .from(inventory)
      .where(scope)
      .get()?.total ?? 0;

  const byDivision = db
    .select({
      division: inventory.division,
      count: sql<number>`count(*)`,
      total: sql<number>`coalesce(sum(${inventory.quantity}*${inventory.unitPrice}),0)`,
    })
    .from(inventory)
    .where(scope)
    .groupBy(inventory.division)
    .orderBy(asc(inventory.division))
    .all();

  const needsAttention = db
    .select({
      id: inventory.id,
      itemCode: inventory.itemCode,
      name: inventory.name,
      division: inventory.division,
      condition: inventory.condition,
      conditionNote: inventory.conditionNote,
    })
    .from(inventory)
    .where(and(scope, sql`${inventory.condition} != 'Baik'`))
    .orderBy(desc(inventory.updatedAt))
    .limit(50)
    .all();

  return c.json({
    total_items: totalItems,
    grand_total: grandTotal,
    by_division: byDivision,
    needs_attention: needsAttention,
  });
});

/* =========================
 * KATALOG PUBLIK (tanpa login, tanpa data harga)
 * Diakses lewat halaman /katalog dan QR code label barang.
 * ========================= */
app.get("/public/catalog", (c) => {
  const q = (c.req.query("q") || "").toLowerCase();
  const division = (c.req.query("division") || "").toLowerCase();
  const { inventory } = schema;

  const where = and(
    eq(inventory.isPublic, true),
    q
      ? sql`lower(${inventory.name}) like ${"%" + q + "%"} or lower(${
          inventory.itemCode
        }) like ${"%" + q + "%"}`
      : undefined,
    division ? sql`lower(${inventory.division}) = ${division}` : undefined
  );

  const items = db
    .select({
      itemCode: inventory.itemCode,
      name: inventory.name,
      division: inventory.division,
      location: inventory.location,
      condition: inventory.condition,
      imagePath: inventory.imagePath,
    })
    .from(inventory)
    .where(where)
    .orderBy(asc(inventory.division), asc(inventory.name))
    .all();

  return c.json({ items });
});

app.get("/public/catalog/:itemCode", (c) => {
  const itemCode = c.req.param("itemCode");
  const { inventory, tickets, inventoryPhotos } = schema;
  const item = db
    .select({
      id: inventory.id,
      itemCode: inventory.itemCode,
      name: inventory.name,
      division: inventory.division,
      location: inventory.location,
      condition: inventory.condition,
      conditionNote: inventory.conditionNote,
      acquiredAt: inventory.acquiredAt,
      imagePath: inventory.imagePath,
    })
    .from(inventory)
    .where(and(eq(inventory.itemCode, itemCode), eq(inventory.isPublic, true)))
    .get();
  if (!item) return c.json({ error: "Not found" }, 404);

  // Riwayat perawatan/upgrade — tanpa data finansial (biaya tetap internal)
  const history = db
    .select({
      id: tickets.id,
      type: tickets.type,
      title: tickets.title,
      description: tickets.description,
      status: tickets.status,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
    })
    .from(tickets)
    .where(eq(tickets.itemId, item.id))
    .orderBy(desc(tickets.createdAt))
    .limit(20)
    .all();

  const photos = db
    .select({ id: inventoryPhotos.id, path: inventoryPhotos.path })
    .from(inventoryPhotos)
    .where(eq(inventoryPhotos.itemId, item.id))
    .orderBy(asc(inventoryPhotos.sortOrder))
    .all();

  const { id, ...publicItem } = item;
  void id;
  return c.json({ ...publicItem, photos, history });
});

/* =========================
 * MAINTENANCE & UPGRADE
 * ========================= */
app.get("/tickets", (c) => {
  const auth = requireAuth(c);
  const { tickets } = schema;
  const status = (c.req.query("status") || "").toUpperCase();
  const type = (c.req.query("type") || "").toUpperCase();
  const q = (c.req.query("q") || "").toLowerCase();

  const where = and(
    auth.role === "admin" && auth.division ? eq(tickets.division, auth.division) : undefined,
    status ? sql`upper(${tickets.status}) = ${status}` : undefined,
    type ? sql`upper(${tickets.type}) = ${type}` : undefined,
    q
      ? sql`lower(${tickets.title}) like ${"%" + q + "%"} or lower(${
          tickets.description
        }) like ${"%" + q + "%"}`
      : undefined
  );

  const data = db
    .select()
    .from(tickets)
    .where(where)
    .orderBy(desc(tickets.updatedAt))
    .all();

  return c.json({ items: data });
});

app.post("/tickets", async (c) => {
  const auth = requireAdmin(c);
  const body = await c.req.json();
  const shape = z.object({
    itemId: z.number().int().min(1),
    type: z.enum(["MAINTENANCE", "UPGRADE"]),
    title: z.string().min(1),
    description: z.string().optional().default(""),
    cost: z.number().int().min(0).default(0),
  });
  const data = shape.parse(body);
  const { inventory, tickets } = schema;
  const item = db.select().from(inventory).where(eq(inventory.id, data.itemId)).get();
  if (!item) throw new HttpError(404, "Item tidak ditemukan");
  if (auth.division && item.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh membuat tiket untuk item divisi sendiri`);
  }
  const res = db.insert(tickets).values({ ...data, division: item.division }).returning().get();
  logActivity({
    division: item.division,
    entityType: "TICKET",
    entityId: res.id,
    action: "CREATED",
    message: `Membuat tiket ${data.type === "UPGRADE" ? "upgrade" : "maintenance"} untuk ${item.itemCode}: ${data.title}`,
    actorId: auth.userId,
  });
  return c.json(res, 201);
});

app.patch("/tickets/:id/status", async (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  const shape = z.object({
    status: z.enum(["OPEN", "IN_PROGRESS", "DONE", "CANCELED"]),
  });
  const data = shape.parse(body);
  const { tickets } = schema;
  const existing = db.select().from(tickets).where(eq(tickets.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, `Admin ${auth.division} hanya boleh mengubah tiket divisi sendiri`);
  }
  const res = db
    .update(tickets)
    .set({ status: data.status, updatedAt: new Date().toISOString() })
    .where(eq(tickets.id, id))
    .returning()
    .get();
  const ticketStatusLabel: Record<typeof data.status, string> = {
    OPEN: "Menunggu",
    IN_PROGRESS: "Dikerjakan",
    DONE: "Selesai",
    CANCELED: "Dibatalkan",
  };
  logActivity({
    division: existing.division ?? "",
    entityType: "TICKET",
    entityId: id,
    action: "STATUS_CHANGED",
    message: `Status tiket "${existing.title}" diubah ke ${ticketStatusLabel[data.status]}`,
    actorId: auth.userId,
  });
  return c.json(res);
});

/* =========================
 * SURAT AJUAN (PROPOSALS)
 * ========================= */
function divisionCode(division: string) {
  const words = division
    .replace(/[^a-zA-Z0-9 ]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "GEN";
  // Satu kata (mis. "IT") -> ambil 3 huruf pertama agar tetap deskriptif.
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase() || "GEN";
  // Banyak kata (mis. "Dokumentasi dan Publikasi") -> inisial tiap kata.
  return words.map((w) => w[0]).join("").toUpperCase().slice(0, 6);
}

app.get("/proposals", (c) => {
  const auth = requireAuth(c);
  const { proposals } = schema;
  const status = (c.req.query("status") || "").toUpperCase();

  const where = and(
    auth.role === "admin" && auth.division ? eq(proposals.division, auth.division) : undefined,
    status ? sql`upper(${proposals.status}) = ${status}` : undefined
  );

  const data = db
    .select()
    .from(proposals)
    .where(where)
    .orderBy(desc(proposals.createdAt))
    .all();

  return c.json({ items: data });
});

app.get("/proposals/:id", (c) => {
  const auth = requireAuth(c);
  const id = Number(c.req.param("id"));
  const { proposals, tickets, users } = schema;
  const proposal = db.select().from(proposals).where(eq(proposals.id, id)).get();
  if (!proposal) return c.json({ error: "Not found" }, 404);
  if (auth.role === "admin" && auth.division && proposal.division !== auth.division) {
    throw new HttpError(403, "Bukan ajuan divisi Anda");
  }
  const items = db.select().from(tickets).where(eq(tickets.proposalId, id)).all();
  const createdBy = db.select().from(users).where(eq(users.id, proposal.createdBy)).get();
  const decidedBy = proposal.decidedBy
    ? db.select().from(users).where(eq(users.id, proposal.decidedBy)).get()
    : null;
  return c.json({
    ...proposal,
    items,
    createdByName: createdBy?.name ?? "",
    decidedByName: decidedBy?.name ?? "",
  });
});

// Buat ajuan draft dari sekumpulan tiket (admin only, divisi sendiri)
app.post("/proposals", async (c) => {
  const auth = requireAdmin(c);
  if (!auth.division) throw new HttpError(400, "Admin harus punya divisi");
  const body = await c.req.json();
  const shape = z.object({
    title: z.string().min(1),
    note: z.string().optional().default(""),
    ticketIds: z.array(z.number().int()).min(1),
  });
  const data = shape.parse(body);
  const { tickets, proposals } = schema;

  const items = db
    .select()
    .from(tickets)
    .where(inArray(tickets.id, data.ticketIds))
    .all();
  if (items.length !== data.ticketIds.length) {
    throw new HttpError(400, "Ada tiket yang tidak ditemukan");
  }
  const invalid = items.find(
    (t) => t.division !== auth.division || t.proposalId != null
  );
  if (invalid) {
    throw new HttpError(400, `Tiket #${invalid.id} bukan milik divisi Anda atau sudah masuk ajuan lain`);
  }

  const totalCost = items.reduce((sum, t) => sum + (t.cost || 0), 0);
  const year = new Date().getFullYear();
  const code = divisionCode(auth.division);
  const countThisYear =
    db
      .select({ count: sql<number>`count(*)` })
      .from(proposals)
      .where(sql`${proposals.number} like ${"AJU/" + code + "/" + year + "/%"}`)
      .get()?.count ?? 0;
  const seq = String(countThisYear + 1).padStart(3, "0");
  const number = `AJU/${code}/${year}/${seq}`;

  const proposal = db
    .insert(proposals)
    .values({
      number,
      title: data.title,
      division: auth.division,
      note: data.note,
      totalCost,
      createdBy: auth.userId,
    })
    .returning()
    .get();

  db.update(tickets)
    .set({ proposalId: proposal.id })
    .where(inArray(tickets.id, data.ticketIds))
    .run();

  logActivity({
    division: auth.division,
    entityType: "PROPOSAL",
    entityId: proposal.id,
    action: "CREATED",
    message: `Membuat draft ajuan ${number}: ${data.title}`,
    actorId: auth.userId,
  });

  return c.json(proposal, 201);
});

// Ajukan ke WD2 (admin only, pemilik divisi, status DRAFT -> SUBMITTED)
app.post("/proposals/:id/submit", (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const { proposals } = schema;
  const existing = db.select().from(proposals).where(eq(proposals.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, "Bukan ajuan divisi Anda");
  }
  if (existing.status !== "DRAFT") {
    throw new HttpError(400, "Ajuan sudah diajukan sebelumnya");
  }
  const res = db
    .update(proposals)
    .set({
      status: "SUBMITTED",
      submittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(proposals.id, id))
    .returning()
    .get();
  logActivity({
    division: existing.division,
    entityType: "PROPOSAL",
    entityId: id,
    action: "SUBMITTED",
    message: `Mengajukan ${existing.number} ke WD 2`,
    actorId: auth.userId,
  });
  return c.json(res);
});

// Keputusan WD2: setuju/tolak (wd2 only, status SUBMITTED -> APPROVED/REJECTED)
app.post("/proposals/:id/decision", async (c) => {
  const auth = requireWd2(c);
  const id = Number(c.req.param("id"));
  const body = await c.req.json();
  const shape = z.object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    note: z.string().optional().default(""),
  });
  const data = shape.parse(body);
  const { proposals } = schema;
  const existing = db.select().from(proposals).where(eq(proposals.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (existing.status !== "SUBMITTED") {
    throw new HttpError(400, "Ajuan belum diajukan atau sudah diputuskan");
  }
  const res = db
    .update(proposals)
    .set({
      status: data.decision,
      decidedBy: auth.userId,
      decisionNote: data.note,
      decidedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(proposals.id, id))
    .returning()
    .get();
  logActivity({
    division: existing.division,
    entityType: "PROPOSAL",
    entityId: id,
    action: "DECIDED",
    message: `Ajuan ${existing.number} ${data.decision === "APPROVED" ? "disetujui" : "ditolak"} oleh WD 2`,
    actorId: auth.userId,
  });
  return c.json(res);
});

// Hapus ajuan draft (admin only, lepas tiket kembali)
app.delete("/proposals/:id", (c) => {
  const auth = requireAdmin(c);
  const id = Number(c.req.param("id"));
  const { proposals, tickets } = schema;
  const existing = db.select().from(proposals).where(eq(proposals.id, id)).get();
  if (!existing) return c.json({ error: "Not found" }, 404);
  if (auth.division && existing.division !== auth.division) {
    throw new HttpError(403, "Bukan ajuan divisi Anda");
  }
  if (existing.status !== "DRAFT") {
    throw new HttpError(400, "Hanya ajuan draft yang bisa dihapus");
  }
  db.update(tickets).set({ proposalId: null }).where(eq(tickets.proposalId, id)).run();
  db.delete(proposals).where(eq(proposals.id, id)).run();
  logActivity({
    division: existing.division,
    entityType: "PROPOSAL",
    entityId: id,
    action: "DELETED",
    message: `Menghapus draft ajuan ${existing.number}`,
    actorId: auth.userId,
  });
  return c.json({ ok: true });
});

/* =========================
 * NOTIFIKASI
 * Sinyal ringan berbasis proposals: WD2 diberi tahu ada ajuan menunggu
 * keputusan; admin pembuat ajuan diberi tahu ada keputusan baru.
 * ========================= */
app.get("/notifications/summary", (c) => {
  const auth = requireAuth(c);
  const { proposals } = schema;

  if (auth.role === "wd2") {
    const where = and(eq(proposals.status, "SUBMITTED"), isNull(proposals.wd2SeenAt));
    const list = db
      .select()
      .from(proposals)
      .where(where)
      .orderBy(desc(proposals.submittedAt))
      .limit(10)
      .all();
    const count =
      db.select({ count: sql<number>`count(*)` }).from(proposals).where(where).get()?.count ?? 0;
    return c.json({ count, items: list });
  }

  const where = and(
    eq(proposals.createdBy, auth.userId),
    inArray(proposals.status, ["APPROVED", "REJECTED"]),
    isNull(proposals.creatorSeenAt)
  );
  const list = db.select().from(proposals).where(where).orderBy(desc(proposals.decidedAt)).limit(10).all();
  const count =
    db.select({ count: sql<number>`count(*)` }).from(proposals).where(where).get()?.count ?? 0;
  return c.json({ count, items: list });
});

app.post("/notifications/mark-seen", (c) => {
  const auth = requireAuth(c);
  const { proposals } = schema;
  const now = new Date().toISOString();

  if (auth.role === "wd2") {
    db.update(proposals)
      .set({ wd2SeenAt: now })
      .where(and(eq(proposals.status, "SUBMITTED"), isNull(proposals.wd2SeenAt)))
      .run();
  } else {
    db.update(proposals)
      .set({ creatorSeenAt: now })
      .where(
        and(
          eq(proposals.createdBy, auth.userId),
          inArray(proposals.status, ["APPROVED", "REJECTED"]),
          isNull(proposals.creatorSeenAt)
        )
      )
      .run();
  }
  return c.json({ ok: true });
});

/* =========================
 * MONITORING
 * ========================= */
// Log aktivitas otomatis — dicatat sistem sendiri dari kegiatan inventaris/maintenance/ajuan
// (lihat logActivity di atas), bukan input manual admin.
app.get("/monitor/logs", (c) => {
  const auth = requireAuth(c);
  const { activityLogs } = schema;
  const entityType = (c.req.query("entityType") || "").toUpperCase();
  const division = (c.req.query("division") || "").trim();
  const where = and(
    auth.role === "admin" && auth.division ? eq(activityLogs.division, auth.division) : undefined,
    auth.role === "wd2" && division ? eq(activityLogs.division, division) : undefined,
    entityType ? eq(activityLogs.entityType, entityType) : undefined
  );
  const data = db
    .select()
    .from(activityLogs)
    .where(where)
    .orderBy(desc(activityLogs.createdAt))
    .limit(200)
    .all();
  return c.json({ items: data });
});

export const GET = handle(app);
export const POST = handle(app);
export const PATCH = handle(app);
export const DELETE = handle(app);
