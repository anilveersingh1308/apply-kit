import { Document, Font, Image, Link, Page, pdf, Text, View } from "@react-pdf/renderer";
import type { Message, Profile, Resume } from "../schema";
import { dates, safeUrl, shortUrl } from "../profile";
import { contactHref, contactPieces, heading, printable } from "../resume";
import { looks, plainSigns as t, type Look } from "./look";
import { fitPages, metrics, normal, paperSize, SIDE, type Fit, type Metrics } from "./fit";

let ready = false;
function fonts(base: string) {
  if (ready) return;
  Font.register({
    family: "Carlito",
    fonts: [
      { src: `${base}/fonts/Carlito-Regular.ttf` },
      { src: `${base}/fonts/Carlito-Bold.ttf`, fontWeight: 700 },
      { src: `${base}/fonts/Carlito-Italic.ttf`, fontStyle: "italic" },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
  ready = true;
}

type Sizes = { fit: Fit; look: (typeof looks)[Look["style"]]; m: Metrics };

function Heading({ children, s }: { children: string; s: Sizes }) {
  return (
    <View
      minPresenceAhead={30}
      style={{
        marginTop: s.m.headTop,
        marginBottom: s.m.headBottom,
        paddingBottom: 1.5,
        borderBottomWidth: s.look.rule ? 0.8 : 0,
        borderBottomColor: s.look.accent,
      }}
    >
      <Text style={{ fontSize: s.m.heading, fontWeight: 700, color: s.look.accent }}>
        {s.look.upper ? t(children).toUpperCase() : t(children)}
      </Text>
    </View>
  );
}

const Bullets = ({ items, s }: { items: string[]; s: Sizes }) =>
  items.map((b, i) => (
    <View key={i} style={{ flexDirection: "row", marginBottom: s.m.bullet, paddingLeft: 4 }}>
      <Text style={{ width: 11 }}>•</Text>
      <Text style={{ flex: 1 }}>{t(b)}</Text>
    </View>
  ));

function Row({ bold, rest, right, url }: { bold: string; rest?: string; right?: string; url?: string }) {
  const href = safeUrl(url ?? "");
  return (
    <View minPresenceAhead={14} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ flex: 1 }}>
        <Text style={{ fontWeight: 700 }}>{t(bold)}</Text>
        {rest ? t(`${bold ? ", " : ""}${rest}`) : ""}
        {href && url ? " | " : ""}
        {href && url ? (
          <Link src={href} style={{ color: "#1f3f6b", textDecoration: "none" }}>
            {t(shortUrl(url))}
          </Link>
        ) : null}
      </Text>
      {right ? <Text>{t(right)}</Text> : null}
    </View>
  );
}

function Contact({ p, s }: { p: Profile; s: Sizes }) {
  const parts = contactPieces(p);
  return (
    <Text style={{ textAlign: s.look.center ? "center" : "left" }}>
      {parts.map((x, i) => (
        <Text key={i}>
          {i ? "  |  " : ""}
          {x.href && contactHref(x.href) ? (
            <Link src={contactHref(x.href)!} style={{ color: s.look.accent, textDecoration: "none" }}>
              {t(x.text)}
            </Link>
          ) : (
            t(x.text)
          )}
        </Text>
      ))}
    </Text>
  );
}

function ResumeDocument({
  r: original,
  look,
  fit,
  pageHeight,
}: {
  r: Resume;
  look: Look;
  fit: Fit;
  pageHeight?: number;
}) {
  const r = printable(original);
  const p = r.profile;
  const m = metrics(look.style, fit);
  const s: Sizes = { fit, look: looks[look.style], m };
  const align = s.look.center ? "center" : "left";
  const gap = { marginBottom: m.entry };
  const sections: Record<string, React.ReactNode> = {
    summary: p.summary ? <Text>{t(p.summary)}</Text> : null,
    skills: p.skills.length
      ? p.skills.map((g, i) => (
          <Text key={i} style={{ marginBottom: m.row }}>
            {g.group ? <Text style={{ fontWeight: 700 }}>{t(g.group)}: </Text> : null}
            {t(g.items.join(", "))}
          </Text>
        ))
      : null,
    experience: p.experience.length
      ? p.experience.map((e, i) => (
          <View key={i} style={gap}>
            <Row
              bold={e.title || e.org}
              rest={[e.title ? e.org : "", e.location].filter(Boolean).join(", ")}
              right={dates(e.start, e.end === "present" ? "Present" : e.end)}
            />
            <Bullets items={e.bullets} s={s} />
          </View>
        ))
      : null,
    projects: p.projects.length
      ? p.projects.map((e, i) => (
          <View key={i} style={gap}>
            <Row bold={e.name} url={e.url} />
            <Bullets items={e.bullets} s={s} />
            {e.tech ? <Text style={{ fontStyle: "italic", paddingLeft: 15 }}>{t(e.tech)}</Text> : null}
          </View>
        ))
      : null,
    education: p.education.length
      ? p.education.map((e, i) => (
          <View key={i} style={{ marginBottom: m.row }}>
            <Row
              bold={e.degree || e.school}
              rest={[e.degree ? e.school : "", e.location].filter(Boolean).join(", ")}
              right={[dates(e.start, e.end), e.score].filter(Boolean).join(" | ")}
            />
          </View>
        ))
      : null,
    certifications: p.certifications.length ? (
      <Bullets items={p.certifications.map((c) => [c.name, c.issuer, c.date].filter(Boolean).join(", "))} s={s} />
    ) : null,
    extras: p.extras.length
      ? p.extras.map((e, i) => (
          <Text key={i} style={{ marginBottom: m.row }}>
            {e.heading ? <Text style={{ fontWeight: 700 }}>{t(e.heading)}: </Text> : null}
            {t(e.items.join(", "))}
          </Text>
        ))
      : null,
  };
  for (const c of r.custom) {
    sections[c.id] = c.items.length ? (
      <Bullets key={c.id} items={c.items} s={s} />
    ) : null;
  }
  return (
    <Document title={`${p.name} - Resume`} author={p.name}>
      <Page
        size={pageHeight ? { width: paperSize[look.paper].width, height: pageHeight } : look.paper}
        style={{
          fontFamily: "Carlito",
          fontSize: m.body,
          lineHeight: m.line,
          color: "#1c1c1c",
          paddingVertical: m.pad,
          paddingHorizontal: SIDE,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: m.name,
                fontWeight: 700,
                color: s.look.accent,
                lineHeight: 1.15,
                textAlign: align,
              }}
            >
              {t(p.name)}
            </Text>
            {p.headline ? (
              <Text style={{ fontSize: m.headline, fontWeight: 700, textAlign: align, marginBottom: 1.5 }}>
                {t(p.headline)}
              </Text>
            ) : null}
            <Contact p={p} s={s} />
          </View>
          {r.photo ? (
            // @react-pdf/renderer has no alt-text prop for Image.
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={r.photo} style={{ width: 63, height: 81, objectFit: "cover", borderRadius: 3 }} />
          ) : null}
        </View>
        {r.order.map((id) =>
          sections[id] ? (
            <View key={id}>
              <Heading s={s}>{heading(r, id)}</Heading>
              {sections[id]}
            </View>
          ) : null,
        )}
      </Page>
    </Document>
  );
}

const countPages = async (blob: Blob) =>
  (new TextDecoder("latin1").decode(await blob.arrayBuffer()).match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length || 1;

export type ResumePdf = { blob: Blob; pages: number; scale: number; fit: Fit; full: boolean };

/** Measures the resume, then fits its typography and spacing to the page in PDF and Word. */
export async function resumePdf(r: Resume, look: Look, base = ""): Promise<ResumePdf> {
  fonts(base);
  const fitted = await fitPages(
    async (fit) => {
      const blob = await pdf(<ResumeDocument r={r} look={look} fit={fit} pageHeight={50_000} />).toBlob();
      const { getDocumentProxy, extractTextItems } = await import("unpdf");
      const document = await getDocumentProxy(new Uint8Array(await blob.arrayBuffer()));
      const { items } = await extractTextItems(document, { pages: [1] });
      const lowest = Math.min(...(items[0] ?? []).map((item) => item.y));
      if (!Number.isFinite(lowest)) throw new Error("The resume page height couldn't be measured.");
      return 50_000 - lowest + metrics(look.style, fit).pad;
    },
    look.style,
    look.paper,
  );
  for (let attempt = 0; attempt < 5; attempt++) {
    const blob = await pdf(<ResumeDocument r={r} look={look} fit={fitted.fit} />).toBlob();
    const pages = await countPages(blob);
    if (pages <= fitted.pages) {
      return { blob, pages, scale: fitted.fit.k, fit: fitted.fit, full: fitted.full };
    }
    fitted.fit = { ...fitted.fit, k: Math.max(0.8, fitted.fit.k - 0.025), g: Math.max(0.7, fitted.fit.g - 0.12) };
  }
  const blob = await pdf(<ResumeDocument r={r} look={look} fit={fitted.fit} />).toBlob();
  const pages = await countPages(blob);
  return { blob, pages, scale: fitted.fit.k, fit: fitted.fit, full: false };
}

export async function letterPdf(p: Profile, m: Message, date: string, look: Look, base = ""): Promise<Blob> {
  fonts(base);
  const s: Sizes = { fit: normal, look: looks[look.style], m: metrics(look.style, normal) };
  return pdf(
    <Document title={`${p.name} - Cover letter`} author={p.name}>
      <Page
        size={look.paper}
        style={{
          fontFamily: "Carlito",
          fontSize: 11.2,
          lineHeight: 1.4,
          color: "#1c1c1c",
          paddingVertical: 52,
          paddingHorizontal: 60,
        }}
      >
        <Text style={{ fontSize: 20, fontWeight: 700, color: s.look.accent, lineHeight: 1.2 }}>{t(p.name)}</Text>
        <Contact p={p} s={s} />
        <Text style={{ marginTop: 20, marginBottom: 12 }}>{t(date)}</Text>
        {m.body.split(/\n{2,}/).map((x, i) => (
          <Text key={i} style={{ marginBottom: 9 }}>
            {t(x)}
          </Text>
        ))}
      </Page>
    </Document>,
  ).toBlob();
}
