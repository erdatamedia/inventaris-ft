import { cookies } from "next/headers";
import { db, schema } from "@/db";
import { eq } from "drizzle-orm";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export type CurrentUser = {
  id: number;
  username: string;
  name: string;
  role: "admin" | "wd2";
  division: string | null;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const { users } = schema;
  const user = db.select().from(users).where(eq(users.id, payload.userId)).get();
  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role as "admin" | "wd2",
    division: user.division,
  };
}
