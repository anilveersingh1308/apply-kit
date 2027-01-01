import { forms, specText } from "@/lib/forms/forms";
import { site } from "@/lib/site";
import { tools } from "@/lib/tools";

export function GET() {
  const sizes = forms.map((f) => {
    const files = f.files.map((x) => `${x.name} ${specText(x)}`).join("; ");
    return `- [${f.name}](${site.url}/forms/${f.id}): ${files}. ${f.sure ? "From the official rules" : "Not confirmed in the official notice"}, ${f.cycle}`;
  });
  const text = `# ${site.name}
> ${site.description}

## Key pages
- [Job applications](${site.url}/apply): a job post and a resume or a few facts become a tailored resume (PDF and Word), email, cover letter, follow-ups, messages and interview practice, in more than 50 languages
- [Form kits](${site.url}/forms): every photo, signature and PDF a form asks for, in the right size
- [Any other form](${site.url}/forms/other): paste a form's instructions and its sizes are read from them
- [All functions](${site.url}/tools)

## Upload sizes (rules change, so check the official notice)
${sizes.join("\n")}

## Functions
${tools.map((t) => `- [${t.name}](${site.url}/tools/${t.id}): ${t.description}`).join("\n")}

## Facts
- Free, no account. Photos, signatures and PDFs are changed inside the browser and are not uploaded.
- [Privacy](${site.url}/privacy), [Terms](${site.url}/terms)
`;
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
