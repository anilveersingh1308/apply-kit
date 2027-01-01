"use client";

import { Link2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { readPicture } from "@/lib/files";
import { limits } from "@/lib/schema";
import { FileDrop } from "./file-drop";
import { ErrorText, Spinner, useBusy } from "./ui";

type Props = {
  job: string;
  setJob: (s: string) => void;
  role: string;
  setRole: (s: string) => void;
  error: string;
};

export function JobPanel({ job, setJob, role, setRole, error }: Props) {
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, run] = useBusy();
  const load = (name: string, get: () => Promise<string>) =>
    run(name, async () => {
      setProblem("");
      try {
        setJob((await get()).slice(0, limits.job));
        setUrl("");
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "That didn't work. Paste the text instead.");
      }
    });

  return (
    <section aria-labelledby="job-title" className="card flex min-w-0 flex-col gap-4 p-4 sm:p-6">
      <h2 id="job-title" className="text-xl font-bold">
        The job
      </h2>
      <div className="flex min-h-0 flex-1 flex-col">
        <label htmlFor="job" className="block text-sm font-semibold">
          Job post, or the message you received
        </label>
        <p id="job-hint" className="mb-1.5 text-sm text-muted">
          Any country, language or field. No post? Write the job and company, like “Nurse at City Hospital”.
        </p>
        <textarea
          id="job"
          rows={9}
          maxLength={limits.job}
          aria-describedby={error ? "job-error" : "job-hint"}
          aria-invalid={Boolean(error)}
          className="field min-h-52 flex-1"
          value={job}
          onChange={(e) => setJob(e.target.value)}
          placeholder="Paste the whole job post here"
        />
        <ErrorText id="job-error">{error}</ErrorText>
      </div>

      <div className="grid gap-3">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) load("link", async () => (await api.jobLink(url.trim())).text);
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Link2 size={18} className="pointer-events-none absolute top-3.5 left-3.5 text-muted" aria-hidden />
            <input
              aria-label="Link to the job post"
              inputMode="url"
              autoCapitalize="none"
              className="field pl-10"
              placeholder="Or paste a link"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <button type="submit" className="btn shrink-0" disabled={Boolean(busy) || !url.trim()}>
            {busy === "link" ? <Spinner /> : null} Get text
          </button>
        </form>
        <FileDrop
          compact
          title="Or add a picture of the job ad"
          hint="A screenshot or photo"
          accept="image/jpeg,image/png,image/webp"
          busy={busy === "image"}
          busyText="Reading the picture…"
          onFile={(f) => load("image", () => readPicture(f))}
        />
        <ErrorText>{problem}</ErrorText>
      </div>

      <div>
        <label htmlFor="role" className="block text-sm font-semibold">
          Which role? <span className="font-normal text-muted">(only if the post lists several)</span>
        </label>
        <input
          id="role"
          className="field mt-1.5"
          maxLength={limits.role}
          placeholder="e.g. Marketing Executive"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        />
      </div>
    </section>
  );
}
