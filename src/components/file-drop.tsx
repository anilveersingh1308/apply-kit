"use client";

import { Upload } from "lucide-react";
import { useId, useState } from "react";
import { Spinner } from "./ui";

type Props = {
  title: string;
  hint: string;
  accept: string;
  busy: boolean;
  busyText: string;
  onFile?: (f: File) => void;
  onFiles?: (f: File[]) => void;
  multiple?: boolean;
  compact?: boolean;
};

export function FileDrop({ title, hint, accept, busy, busyText, onFile, onFiles, multiple, compact }: Props) {
  const [over, setOver] = useState(false);
  const id = useId();
  const take = (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length || busy) return;
    if (onFiles) onFiles(multiple ? files : files.slice(0, 1));
    else onFile?.(files[0]);
  };
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      className={`relative flex items-center gap-3 rounded-xl border-2 border-dashed px-4 has-focus-visible:outline-2 has-focus-visible:outline-accent ${compact ? "min-h-14 py-2" : "min-h-32 flex-col justify-center py-5 text-center"} ${over ? "border-accent bg-[#f4f7ff]" : "border-[#8a99b0] bg-bg"}`}
    >
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={busy}
        aria-describedby={id}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-accent">
        {busy ? <Spinner /> : <Upload size={20} aria-hidden />}
      </span>
      <span>
        <span className="block font-semibold">{busy ? busyText : title}</span>
        <span id={id} className="block text-sm text-muted">
          {hint}
        </span>
      </span>
    </label>
  );
}
