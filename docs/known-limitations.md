# Known limitations

Checked on 2027-01-01.

## Latest local verification
- Production build passed.
- `npm test`: 63 tests across 4 files passed.
- `node tests/screens.mjs`: 186 checks passed at 360, 768 and 1440 px, including resume PDF/Word exports.
- `node tests/tools.mjs`: 166 file-tool checks passed.
- TypeScript and ESLint checks passed. The app was not deployed.

## Form sizes
- 22 forms are built in. Sizes for SSC, NEET, CUET, CTET, IBPS and UPSC were read in the authority's own documents. Those for SBI, LIC,
  GATE, PAN, passport, visas, UPPSC, LinkedIn, Naukri and NATS come from official pages, some of them only as search excerpts.
- **Railway (RRB) and JEE Main could not be confirmed officially.** Both pages carry a warning.
- LIC has no signature size, because none was found. SBI and LIC reuse the IBPS tips on ink and background.
- A form that gives only KB (NEET, CUET, JEE, UPSC photo) gets the usual 3.5 × 4.5 cm shape. That shape is our choice, not their rule.
- Rules change with every notice. Someone has to review `src/lib/forms/forms.ts` before each exam season.
- "Any other form" reads pasted instructions with AI. Numbers that are not in the text are dropped, and the person confirms the rest.

## Files
- Background removal works for people only. Loose hair and glasses can look cut out. Passport offices, NEET, US, UK and Schengen
  forbid edited photos, so it is off there.
- The face finder places the head by a usual proportion. It doesn't judge expression, glasses, shadows or how old the photo is.
- PDF to Word keeps the words only. PDF to Excel or PowerPoint is not offered.
- Word to PDF uses the browser's print window. Complicated layouts can shift, so the pages are shown first.
- Shrinking a PDF first lightens its pictures. If that isn't enough, pages become pictures and text can't be selected. The page says so.
- "Sign" places a picture of a signature. It is not a certificate-based digital signature.
- Some portals refuse files that were padded to reach a smallest size. None is known, but none was tried.
- No upload was made to a real government portal.

## Free AI allowance (job applications, picture to text, pasted rules)
Groq's free plan allows 100 requests a day and 8,000 tokens a minute for each model. One job application uses about five requests, up to
three of them on the same model: roughly 30 applications a day for all visitors together, and about one a minute. After that the app
waits briefly, then makes a simple draft and says so. A public launch needs a paid Groq plan. The file functions have no such limit.

## Job applications
- AI wording varies. The second reading can miss a claim, and may not finish when the minute's allowance is used up; the page then warns.
- PDF and Word resumes share a measured page fit and support optional cropped profile photos. Resume edits and message changes can be undone
  until the page is closed; history is intentionally kept in memory and is not restored after a reload.
- The photo is stored in the browser with its application, is not sent to the AI service, and should be left out when an employer requests
  a photo-free resume.
- The "I led..." check works in English only. Numbers and addresses are checked in every language.
- Real answers were judged in English and German. German had some grammar slips. Other languages were not judged by a fluent reader.
- Resumes in Hindi, Arabic, Chinese and similar scripts use the browser's "Save as PDF" window.
- LinkedIn, Indeed and some other sites block link reading. The page then asks for pasted text or a screenshot.
- Nothing is sent for the person. The app opens Gmail, a mail app or WhatsApp with the text filled in.

## Storage
Resume details, applications and, if chosen, the photo and signature stay in one browser on one device.

## Not tested
- Safari, Firefox and real phones. Checks used Chrome at phone, tablet and desktop sizes.
- Many visitors at once. The rate limit is counted in memory by each server process.
- The Word files in Microsoft Word itself.

## Before public launch
- Final name, domain, hosting and account.
- Paid Groq plan, and Zero Data Retention switched on.
- A contact address and grievance contact for the privacy page, and a legal read of both legal pages.
