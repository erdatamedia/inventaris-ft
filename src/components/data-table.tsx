import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function DataTable({
  headers,
  rows,
  limit = 10,
}: {
  headers: string[];
  rows: ReactNode[][];
  limit?: number;
}) {
  const sliced = rows.slice(0, limit);
  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            {headers.map((h, i) => (
              <TableHead key={i}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sliced.map((r, idx) => (
            <TableRow key={idx}>
              {r.map((c, ci) => (
                <TableCell key={ci} className="whitespace-nowrap">
                  {c}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {sliced.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={headers.length}
                className="text-center text-muted-foreground"
              >
                No data
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
