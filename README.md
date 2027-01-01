# ApplyKit

One place for applying: a job, an exam, a card or a visa. "ApplyKit" is a working name; change it in `src/lib/site.ts`.

- **Jobs** (`/apply`): a job post becomes a tailored resume (PDF and Word), email, cover letter, follow-ups, messages and interview practice.
- **Forms** (`/forms`): pick one of 22 forms, or paste any form's instructions, and get every photo, signature and PDF in the right size, together.
- **Files** (`/tools`): 17 functions to crop, resize, convert, shrink, join, split, sign, hide details, unlock and print.

People find functions they didn't know about in four ways: the home page looks at a dropped file and says what it is good for, every result
offers three next steps with the file already loaded, a search understands everyday words and Hinglish (Ctrl+K), and the home page lists six
that are often missed.

## Run it

Needs Node 22 or newer.

```
npm install
copy .env.example .env.local     (then add a Groq key)
npm run build
npm start                        http://localhost:3500
```

`npm run dev` starts the development version on the same port.

Without a key the app still works, but only makes a simple English draft from the person's own words, and says so.

## Job applications

| Situation | How |
|---|---|
| Has a resume | Upload PDF, Word, text or a photo, or paste it. It is read once and remembered. |
| Has a resume and something new | "Anything new or special to mention?" adds a course, a shared school, a joining date. |
| Has no resume | "I don't have one": free notes in any language, plus name, phone and email. |
| Wants to use only some facts | "Choose what to use": unticked parts are removed before anything is sent. |
| Job post | Text, link, screenshot or photo. "Which role?" picks one from a post that lists several. |

### Resume editor

Open **Edit text** to change contact details, links, headings, dates, skills and every entry. Add, remove and reorder
lines and entries; show, hide and reorder built-in sections or add custom ones. A profile photo is optional, can be
cropped in the editor, stays in this browser and is included in the PDF and Word files. Some employers prefer resumes
without a photo.

**Undo** and **Redo**, Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z cover resume changes, email/message edits, photo changes,
suggested skills and restored entries. Text typed into the same field is grouped into one history step.

## How it stays truthful

1. Employers, schools, dates, marks and contact details are copied by code from the person's details
   (`mergeResume` in `src/lib/profile.ts`). The writer only supplies wording and order.
2. Skills that can't be traced to the person are taken out and offered under "Add only if true".
3. A second AI reading compares each sentence with the facts and corrects it (`src/server/review.ts`).
4. Code then flags unknown numbers, addresses, blanks and "I led..." claims (`src/lib/facts.ts`). The claim check is
   English only.

These reduce invented claims; they can't rule them out. The person is told to read everything.

## Forms and files

- Everything runs in the visitor's browser. No photo, signature or PDF is uploaded, except in "Picture to text", which says so first.
- `src/lib/forms/forms.ts` holds every form's rules with the document they came from. **To add a form, add an entry there.** Its page, search
  entry, sitemap line and suggestions follow by themselves. `sure: false` shows a warning.
- `src/lib/tools.ts` lists the functions, their search words and what is suggested after each.
- `src/lib/media`: `image.ts` (open, cut, save inside a KB range), `bytes.ts` (DPI, smallest size), `ink.ts` (clean signatures), `person.ts`
  (face, background), `pdf.ts`, `auto.ts` (makes one form file with no questions).
- `src/components/tools`: the screens. `form-kit.tsx` is the kit, `tool-view.tsx` the frame around each function.
- The face and background models in `public/models` are MediaPipe's (Apache 2.0). `npm install` copies their engine to `public/mediapipe`.

## Where the job part is

- `src/components` screens. `workbench.tsx` is the form, `results.tsx` the finished application, and `resume-sheet.tsx`
  the editor.
- `src/lib` shared rules, browser storage and edit history (`store.ts`), resume content (`resume.ts`), file reading
  (`files.ts`), and fitted PDF/Word output (`render/`).
- `src/server` AI calls (`ai.ts`), instructions (`prompts.ts`), no-AI fallback (`basic.ts`), limits (`guard.ts`), job
  links (`job-link.ts`).
- `src/app/api` six small routes. There is no database; nothing a person writes is stored on the server.

## Settings (`.env.local`)

| Name | Meaning |
|---|---|
| `GROQ_API_KEY` | Needed for AI writing. Turn on Zero Data Retention in Groq's Data Controls before going public. |
| `AI_PROVIDERS` | `groq` by default. |
| `GEMINI_API_KEY` | Only with `AI_PROVIDERS=groq,gemini` **and a paid Google project**. Google's free terms forbid personal information and let reviewers read it. Update the privacy page if you turn it on. |
| `GROQ_TOKENS_PER_MINUTE` | 8000 fits the free plan. Raise it on a paid plan. |
| `AI_MODELS_READ`, `_TAILOR`, `_WRITE`, `_REVIEW`, `_REWRITE`, `_IMAGE` | Replace models when a provider retires one: `groq:model-a,groq:model-b`. |
| `NEXT_PUBLIC_SITE_URL` | The public address, set before the build. |
| `CLIENT_IP_HEADER` | The header in which the host puts the visitor's address, such as `cf-connecting-ip`. Without it all visitors share one rate limit. |

## Tests

- `npm test` rules and server, no network.
- `npm run test:screens` the running app at phone, tablet and desktop sizes: both parts, every function, finished files, accessibility.
  `node tests/tools.mjs photo,pdf` runs single parts.
- `npm run test:ai nurse-germany` real answers for an invented person, saved in `.local/`. Uses the daily allowance.

See `docs/known-limitations.md` before publishing.
