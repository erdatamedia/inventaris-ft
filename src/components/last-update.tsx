// src/components/last-update.tsx
"use client";
import { useEffect, useState } from "react";

export function LastUpdate({ iso }: { iso?: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const d = iso ? new Date(iso) : new Date();
    setText(d.toLocaleString("id-ID"));
  }, [iso]);
  return <span>{text}</span>;
}
