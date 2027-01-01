"use client";

import { RefreshCw } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { keep, takeOver, useKept } from "@/lib/carry";
import { showSize } from "@/lib/media/bytes";
import { isImage, isPdf, isWord } from "@/lib/media/image";
import { findTool, type ToolId } from "@/lib/tools";
import { FileDrop } from "../file-drop";
import { ErrorText, Spinner, toast, Toasts } from "../ui";
import { NextSteps } from "./next-steps";

const wait = () => (
  <p className="flex min-h-40 items-center justify-center gap-2 text-muted">
    <Spinner /> Opening…
  </p>
);
const ImageStudio = dynamic(() => import("./image-studio").then((m) => m.ImageStudio), { ssr: false, loading: wait });
const DrawPad = dynamic(() => import("./draw-pad").then((m) => m.DrawPad), { ssr: false, loading: wait });
const PdfStudio = dynamic(() => import("./pdf-studio").then((m) => m.PdfStudio), { ssr: false, loading: wait });
const MarkStudio = dynamic(() => import("./mark-studio").then((m) => m.MarkStudio), { ssr: false, loading: wait });
const KbTool = dynamic(() => import("./small-tools").then((m) => m.KbTool), { ssr: false, loading: wait });
const ConvertTool = dynamic(() => import("./small-tools").then((m) => m.ConvertTool), { ssr: false, loading: wait });
const SheetTool = dynamic(() => import("./small-tools").then((m) => m.SheetTool), { ssr: false, loading: wait });
const JoinTool = dynamic(() => import("./small-tools").then((m) => m.JoinTool), { ssr: false, loading: wait });
const PasswordTool = dynamic(() => import("./small-tools").then((m) => m.PasswordTool), { ssr: false, loading: wait });
const TextTool = dynamic(() => import("./small-tools").then((m) => m.TextTool), { ssr: false, loading: wait });

const many: ToolId[] = [
  "image-size-kb",
  "convert",
  "images-to-pdf",
  "merge-pdf",
  "join-images",
  "compress-pdf",
  "organise-pdf",
];
const prompts: Partial<Record<ToolId, string>> = {
  "passport-photo": "Add a photo of your face",
  signature: "Add a photo of your signature",
  "white-background": "Add a photo of a person",
  "photo-sheet": "Add your finished photo",
  "join-images": "Add two or more pictures",
  "sign-pdf": "Add the document to sign",
  "hide-details": "Add the ID copy or document",
  "pdf-password": "Add the PDF",
};

/** One frame for every function: add a file, work on it, then see what else it can do. */
export function ToolView({ id }: { id: ToolId }) {
  const tool = findTool(id);
  const [files, setFiles] = useState<File[]>([]);
  const [round, setRound] = useState(0);
  const [made, setMade] = useState<File | null>(null);
  const [error, setError] = useState("");
  const kept = useKept();
  const takes = tool?.takes ?? [];
  const fits = (f: File) =>
    (takes.includes("image") && isImage(f)) ||
    (takes.includes("pdf") && isPdf(f)) ||
    (takes.includes("word") && isWord(f));

  const begin = (list: File[]) => {
    const good = list.filter(fits);
    if (!good.length) {
      const want = [
        takes.includes("image") && "a picture",
        takes.includes("pdf") && "a PDF",
        takes.includes("word") && "a Word file",
      ];
      setError(`Add ${want.filter(Boolean).join(" or ")}.`);
      return;
    }
    setError("");
    setMade(null);
    setFiles(good);
    setRound((r) => r + 1);
  };
  useEffect(() => {
    const brought = takeOver(fits);
    // The file comes from the previous function, outside React, so it can only be picked up here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (brought.length) begin(brought);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!tool) return null;
  const accept = [
    takes.includes("image") && "image/*,.heic,.heif",
    takes.includes("pdf") && "application/pdf,.pdf",
    takes.includes("word") && ".docx",
  ]
    .filter(Boolean)
    .join(",");
  const hint = [
    takes.includes("image") && "JPG, PNG, WebP or iPhone HEIC",
    takes.includes("pdf") && "PDF",
    takes.includes("word") && "Word",
  ]
    .filter(Boolean)
    .join(", ");
  const saved =
    id === "signature"
      ? kept.signature
      : ["passport-photo", "photo-sheet", "white-background"].includes(id)
        ? kept.photo
        : undefined;
  const f = files[0];

  return (
    <div>
      {f ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
            <p className="min-w-0 text-sm text-muted wrap-anywhere">
              {files.length === 1 ? (
                <>
                  <b className="text-ink">{f.name}</b>, {showSize(f.size)}
                </>
              ) : (
                `${files.length} files`
              )}
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setFiles([]);
                setMade(null);
              }}
            >
              <RefreshCw size={17} aria-hidden /> Start again
            </button>
          </div>
          <div key={round}>
            {id === "passport-photo" ? <ImageStudio file={f} kind="photo" start="photo" onMade={setMade} /> : null}
            {id === "signature" ? <ImageStudio file={f} kind="signature" start="ink" onMade={setMade} /> : null}
            {id === "resize-image" ? <ImageStudio file={f} start="resize" onMade={setMade} /> : null}
            {id === "crop-image" ? <ImageStudio file={f} start="crop" onMade={setMade} /> : null}
            {id === "white-background" ? <ImageStudio file={f} start="background" onMade={setMade} /> : null}
            {id === "image-size-kb" ? <KbTool files={files} onMade={setMade} /> : null}
            {id === "photo-sheet" ? <SheetTool file={f} onMade={setMade} /> : null}
            {id === "join-images" ? <JoinTool files={files} onMade={setMade} /> : null}
            {id === "convert" ? <ConvertTool files={files} onMade={setMade} /> : null}
            {id === "images-to-pdf" ? <PdfStudio files={files} first="images" onMade={setMade} /> : null}
            {id === "merge-pdf" ? <PdfStudio files={files} first="merge" onMade={setMade} /> : null}
            {id === "organise-pdf" ? <PdfStudio files={files} first="organise" onMade={setMade} /> : null}
            {id === "compress-pdf" ? <PdfStudio files={files} first="compress" onMade={setMade} /> : null}
            {id === "sign-pdf" ? <MarkStudio file={f} mode="sign" onMade={setMade} /> : null}
            {id === "hide-details" ? <MarkStudio file={f} mode="hide" onMade={setMade} /> : null}
            {id === "pdf-password" ? <PasswordTool file={f} onMade={setMade} /> : null}
            {id === "picture-to-text" ? <TextTool file={f} onMade={setMade} /> : null}
          </div>
        </>
      ) : (
        <div className="mx-auto max-w-2xl">
          <FileDrop
            title={prompts[id] ?? (many.includes(id) ? "Add your files" : "Add your file")}
            hint={`${hint}. Drop ${many.includes(id) ? "them" : "it"} here or tap to choose.`}
            accept={accept}
            multiple={many.includes(id)}
            busy={false}
            busyText=""
            onFiles={begin}
          />
          <ErrorText>{error}</ErrorText>
          {saved ? (
            <button type="button" className="btn mt-3 w-full" onClick={() => begin([saved])}>
              Use my saved {id === "signature" ? "signature" : "photo"}
            </button>
          ) : null}
          {id === "signature" ? (
            <div className="mt-6">
              <p className="mb-3 text-center text-sm font-semibold text-muted">or sign here</p>
              <DrawPad onDone={(x) => begin([x])} />
            </div>
          ) : null}
        </div>
      )}
      {made && (id === "passport-photo" || id === "signature") && !kept[id === "signature" ? "signature" : "photo"] ? (
        <p className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          Need it again for other forms?
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const ok = await keep(id === "signature" ? "signature" : "photo", f);
              toast(
                ok ? "Kept on this device. Form kits will fill it in for you." : "This browser couldn't keep it.",
                !ok,
              );
            }}
          >
            Keep the original on this device
          </button>
        </p>
      ) : null}
      {made ? <NextSteps after={id} file={made} /> : null}
      <Toasts />
    </div>
  );
}
