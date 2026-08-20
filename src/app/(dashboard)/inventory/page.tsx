import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { InventoryClient } from "@/components/inventory-client";

export default async function InventoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <InventoryClient role={user.role} division={user.division} />;
}
