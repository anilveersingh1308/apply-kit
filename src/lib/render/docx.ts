import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableBorders,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
  type ParagraphChild,
} from "docx";
import type { Message, Profile, Resume } from "../schema";
import { dates, profileText, safeUrl, shortUrl } from "../profile";
import { contactHref, contactPieces, heading, printable } from "../resume";
import { isRightToLeft, looks, type Look } from "./look";
import { metrics, normal, SIDE, type Fit } from "./fit";

const FONT = "Calibri";
const page = { A4: { width: 11906, height: 16838 }, LETTER: { width: 12240, height: 15840 } };
const MARGIN = SIDE * 20;

export async function resumeDocx(r: Resume, look: Look, fit: Fit = normal): Promise<Blob> {
  r = printable(r);
  const p = r.profile;
  const s = looks[look.style];
  const m = metrics(look.style, fit);
  const rtl = isRightToLeft(profileText(p));
  const half = (pt: number) => Math.round(pt * 2);
  const color = s.accent.slice(1);
  const run = (text: string, o: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) =>
    new TextRun({
      text,
      font: FONT,
      size: half(o.size ?? s.body),
      bold: o.bold,
      italics: o.italics,
      color: o.color,
      rightToLeft: rtl,
    });
  const link = (text: string, url: string): ParagraphChild => {
    const href = safeUrl(url);
    return href ? new ExternalHyperlink({ link: href, children: [run(text, { color })] }) : run(text);
  };
  const para = (
    children: ParagraphChild[],
    o: { after?: number; bullet?: boolean; tab?: boolean; center?: boolean; keep?: boolean } = {},
  ) =>
    new Paragraph({
      children,
      bidirectional: rtl,
      keepNext: o.keep,
      alignment: o.center ? AlignmentType.CENTER : undefined,
      bullet: o.bullet ? { level: 0 } : undefined,
      tabStops: o.tab ? [{ type: TabStopType.RIGHT, position: page[look.paper].width - MARGIN * 2 }] : undefined,
      spacing: { after: Math.round((o.after ?? 1.5) * fit.k * fit.g * 20), line: Math.round(m.body * m.line * 20) },
    });
  const row = (bold: string, rest: string, right: string, url = "") =>
    para(
      [
        run(bold, { bold: true }),
        ...(rest ? [run(`${bold ? ", " : ""}${rest}`)] : []),
        ...(url ? [run(" | "), link(shortUrl(url), url)] : []),
        ...(right ? [run(`\t${right}`)] : []),
      ],
      { tab: Boolean(right), after: 15, keep: true },
    );
  const bullets = (items: string[]) => items.map((b) => para([run(b)], { bullet: true, after: m.bullet * 20 }));
  const labelled = (label: string, items: string[]) =>
    para([...(label ? [run(`${label}: `, { bold: true })] : []), run(items.join(", "))]);

  const sections: Record<string, Paragraph[]> = {
    summary: p.summary ? [para([run(p.summary)])] : [],
    skills: p.skills.map((g) => labelled(g.group, g.items)),
    experience: p.experience.flatMap((e) => [
      row(e.title || e.org, [e.title ? e.org : "", e.location].filter(Boolean).join(", "), dates(e.start, e.end === "present" ? "Present" : e.end)),
      ...bullets(e.bullets),
    ]),
    projects: p.projects.flatMap((e) => [
      row(e.name, "", "", e.url),
      ...bullets(e.bullets),
      ...(e.tech ? [para([run(e.tech, { italics: true })])] : []),
    ]),
    education: p.education.map((e) =>
      row(
        e.degree || e.school,
        [e.degree ? e.school : "", e.location].filter(Boolean).join(", "),
        [dates(e.start, e.end), e.score].filter(Boolean).join(" | "),
      ),
    ),
    certifications: bullets(p.certifications.map((c) => [c.name, c.issuer, c.date].filter(Boolean).join(", "))),
    extras: p.extras.map((e) => labelled(e.heading, e.items)),
  };
  const contact: ParagraphChild[] = contactPieces(p).flatMap((x, i) =>
    i
      ? [run("  |  "), x.href && contactHref(x.href) ? link(x.text, contactHref(x.href)!) : run(x.text)]
      : [x.href && contactHref(x.href) ? link(x.text, contactHref(x.href)!) : run(x.text)],
  );
  for (const c of r.custom) {
    sections[c.id] = bullets(c.items);
  }

  const headingBlock = (id: string) =>
    new Paragraph({
      children: [
        run(s.upper ? heading(r, id).toUpperCase() : heading(r, id), {
          bold: true,
          size: m.heading,
          color,
        }),
      ],
      heading: "Heading2",
      bidirectional: rtl,
      keepNext: true,
      spacing: { before: Math.round(m.headTop * 20), after: Math.round(m.headBottom * 20) },
      border: s.rule ? { bottom: { style: BorderStyle.SINGLE, size: 6, color, space: 1 } } : undefined,
    });

  const header = [
    para([run(p.name, { bold: true, size: m.name, color })], { after: 0, center: s.center }),
    ...(p.headline ? [para([run(p.headline, { bold: true, size: m.headline })], { after: m.row * 20, center: s.center })] : []),
    para(contact, { center: s.center }),
  ];
  const photo = r.photo.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/)?.[1];
  const withPhoto = photo
    ? [
        new Table({
          width: { size: page[look.paper].width - MARGIN * 2, type: WidthType.DXA },
          columnWidths: [page[look.paper].width - MARGIN * 2 - 1900, 1900],
          borders: TableBorders.NONE,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: page[look.paper].width - MARGIN * 2 - 1900, type: WidthType.DXA },
                  children: header,
                }),
                new TableCell({
                  width: { size: 1900, type: WidthType.DXA },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new ImageRun({
                          type: "jpg",
                          data: Uint8Array.from(atob(photo), (c) => c.charCodeAt(0)),
                          transformation: { width: 84, height: 108 },
                          altText: { name: "Profile photo", description: "Resume profile photo", title: "Profile photo" },
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ]
    : header;

  return Packer.toBlob(
    new Document({
      creator: p.name,
      title: `${p.name} - Resume`,
      sections: [
        {
          properties: {
            page: {
              size: page[look.paper],
              margin: { top: Math.round(m.pad * 20), bottom: Math.round(m.pad * 20), left: MARGIN, right: MARGIN },
            },
          },
          children: [
            ...withPhoto,
            ...r.order.flatMap((id) =>
              sections[id]?.length
                ? [headingBlock(id), ...sections[id]]
                : [],
            ),
          ],
        },
      ],
    }),
  );
}

export async function letterDocx(p: Profile, m: Message, date: string, look: Look): Promise<Blob> {
  const rtl = isRightToLeft(m.body);
  const line = (text: string, o: { bold?: boolean; size?: number; after?: number } = {}) =>
    new Paragraph({
      bidirectional: rtl,
      spacing: { after: o.after ?? 180, line: 290 },
      children: text.split("\n").map(
        (part, i) =>
          new TextRun({
            text: part,
            break: i ? 1 : 0,
            font: FONT,
            size: (o.size ?? 11) * 2,
            bold: o.bold,
            rightToLeft: rtl,
          }),
      ),
    });
  return Packer.toBlob(
    new Document({
      creator: p.name,
      title: `${p.name} - Cover letter`,
      sections: [
        {
          properties: {
            page: { size: page[look.paper], margin: { top: 1200, bottom: 1200, left: 1200, right: 1200 } },
          },
          children: [
            line(p.name, { bold: true, size: 18, after: 20 }),
            line([p.phone, p.email, p.location].filter(Boolean).join("  |  "), { after: 360 }),
            line(date, { after: 260 }),
            ...m.body.split(/\n{2,}/).map((x) => line(x)),
          ],
        },
      ],
    }),
  );
}
