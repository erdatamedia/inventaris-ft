import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-server";
import { ProposalsClient } from "@/components/proposals-client";

export default async function ProposalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Ajuan ke WD 2</h1>
        <p className="text-sm text-muted-foreground">
          Surat ajuan maintenance / upgrade barang untuk disampaikan ke Wakil Dekan 2 Fakultas Teknik.
        </p>
      </div>
      <ProposalsClient role={user.role} />
    </div>
  );
}
