"use client";

import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <Button onClick={() => window.print()}>
      <Printer size={16} /> Cetak / Simpan PDF
    </Button>
  );
}
