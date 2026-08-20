import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { TicketsClient } from "@/components/tickets-client";

export default async function MaintenancePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <Suspense>
      <TicketsClient role={user.role} />
    </Suspense>
  );
}
