import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { MonitoringClient } from "@/components/monitoring-client";

export default async function MonitoringPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <MonitoringClient role={user.role} />;
}
