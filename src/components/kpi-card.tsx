import { Card, CardContent } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function KpiCard({
  title,
  value,
  hint,
  icon: Icon,
}: {
  title: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
}) {
  return (
    <Card className="py-5 gap-2">
      <CardContent className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          {Icon && <Icon size={14} strokeWidth={2} />}
          <span className="text-sm">{title}</span>
        </div>
        <div className="text-2xl font-semibold tracking-tight">{value}</div>
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      </CardContent>
    </Card>
  );
}
