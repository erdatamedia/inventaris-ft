// src/components/last-update.tsx
"use client";
import { useEffect, useState } from "react";
import { formatDateTimeID } from "@/lib/datetime";

export function LastUpdate({ iso }: { iso?: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    setText(formatDateTimeID(iso ?? new Date()));
  }, [iso]);
  return <span>{text}</span>;
}
