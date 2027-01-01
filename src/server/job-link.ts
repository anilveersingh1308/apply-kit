import "server-only";
import { lookup as dnsLookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

export class LinkError extends Error {}

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, bits, "ipv4");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const specialV6 = new BlockList();
for (const [net, bits] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
] as const)
  specialV6.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !blocked.check(ip, "ipv4");
  if (kind === 6) return publicV6.check(ip, "ipv6") && !specialV6.check(ip, "ipv6");
  return false;
}

export function checkLink(raw: string): URL {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new LinkError("That isn't a full web address.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !["80", "443"].includes(url.port))
  )
    throw new LinkError("Only normal web page addresses can be opened.");
  if (
    isIP(host)
      ? !isPublicAddress(host)
      : !host.includes(".") || /\.(local|internal|localhost|lan|home|arpa)$/i.test(host)
  )
    throw new LinkError("That address isn't a public web page.");
  return url;
}

/** The address is checked at connection time, so a name cannot be swapped for a private address after the check. */
const safeLookup: LookupFunction = (host, options, done) => {
  dnsLookup(host, { ...options, all: true }, (err, found) => {
    if (err) return done(err, "", 0);
    const list = found as unknown as { address: string; family: number }[];
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) return done(new Error("private address"), "", 0);
    if (options.all) return (done as unknown as (e: null, a: typeof list) => void)(null, list);
    done(null, list[0].address, list[0].family);
  });
};

const MAX_BYTES = 2_500_000;

function get(url: URL): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? httpsRequest : httpRequest)(
      url,
      {
        lookup: safeLookup,
        signal: AbortSignal.timeout(12_000),
        headers: {
          "user-agent": "Mozilla/5.0 (compatible; job post reader)",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en,*;q=0.5",
          "accept-encoding": "identity",
        },
      },
      resolve,
    );
    req.on("error", reject);
    req.end();
  });
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  bull: "•",
  hellip: "…",
  rupee: "₹",
  euro: "€",
  pound: "£",
};
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|\w{2,8});/gi, (all, e: string) => {
    if (e[0] !== "#") return entities[e.toLowerCase()] ?? all;
    const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

const noise = ["script", "style", "noscript", "svg", "nav", "header", "footer", "form", "template", "iframe"];

/** One pass over the page. An unclosed tag is searched for once only, so a hostile page can't slow this down. */
function dropNoise(html: string): string {
  const lower = html.toLowerCase();
  const never = new Set<string>();
  const opening = new RegExp(`<!--|<(${noise.join("|")})(?=[\\s>/])`, "g");
  let out = "";
  let from = 0;
  for (let m = opening.exec(lower); m; m = opening.exec(lower)) {
    const close = m[1] ? `</${m[1]}` : "-->";
    if (never.has(close)) continue;
    const end = lower.indexOf(close, m.index);
    if (end < 0) {
      never.add(close);
      continue;
    }
    out += html.slice(from, m.index) + " ";
    from = m[1] ? lower.indexOf(">", end) + 1 || lower.length : end + 3;
    opening.lastIndex = from;
  }
  return out + html.slice(from);
}

export function htmlToText(html: string): string {
  return decode(
    dropNoise(html)
      .replace(/<li(?=[\s>])[^<>]*>/gi, "\n- ")
      .replace(/<(?:br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/section|\/ul)(?=[\s>/])[^<>]*>/gi, "\n")
      .replace(/<[^<>]+>/g, " "),
  )
    .split("\n")
    .map((line) => line.replace(/[ \t\r\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function* jsonLd(html: string): Generator<string> {
  const lower = html.toLowerCase();
  for (let at = lower.indexOf("application/ld+json"); at >= 0; at = lower.indexOf("application/ld+json", at)) {
    const start = lower.indexOf(">", at) + 1;
    const end = lower.indexOf("</script", start);
    if (!start || end < 0) return;
    yield html.slice(start, end);
    at = end;
  }
}

function slice(html: string, tag: string): string | null {
  const lower = html.toLowerCase();
  const start = lower.indexOf(`<${tag}`);
  const end = lower.lastIndexOf(`</${tag}`);
  return start >= 0 && end > start ? html.slice(start, end) : null;
}
type Json = Record<string, unknown>;
const s = (v: unknown): string =>
  typeof v === "string"
    ? v
    : Array.isArray(v)
      ? v.map(s).filter(Boolean).join(", ")
      : v && typeof v === "object"
        ? s((v as Json).name)
        : "";

/** Most job boards publish a machine-readable JobPosting, which is cleaner than the page itself. */
export function readJobPage(html: string): string {
  for (const block of jsonLd(html)) {
    try {
      const stack: unknown[] = [JSON.parse(block)];
      for (let n = 0; stack.length && n < 500; n++) {
        const node = stack.pop();
        if (Array.isArray(node)) stack.push(...node);
        else if (node && typeof node === "object") {
          const job = node as Json;
          if (s(job["@type"]).includes("JobPosting") && job.description) {
            const places = [job.jobLocation]
              .flat()
              .map((p) => (p as Json | undefined)?.address as Json | undefined)
              .filter(Boolean);
            const where = places
              .map((a) => [a?.addressLocality, a?.addressRegion, a?.addressCountry].map(s).filter(Boolean).join(", "))
              .join("; ");
            return [
              `Job title: ${decode(s(job.title))}`,
              `Company: ${decode(s(job.hiringOrganization))}`,
              where && `Location: ${where}`,
              job.employmentType && `Type: ${s(job.employmentType)}`,
              job.validThrough && `Apply by: ${s(job.validThrough).slice(0, 10)}`,
              "",
              htmlToText(decode(s(job.description))),
            ]
              .filter((x) => typeof x === "string")
              .join("\n");
          }
          stack.push(...Object.values(job).filter((v) => v && typeof v === "object"));
        }
      }
    } catch {}
  }
  return `${htmlToText(slice(html, "title") ?? "")}\n\n${htmlToText(slice(html, "main") ?? slice(html, "body") ?? html)}`.trim();
}

export async function openJobLink(raw: string): Promise<string> {
  let url = checkLink(raw);
  for (let hop = 0; hop < 5; hop++) {
    let res: IncomingMessage;
    try {
      res = await get(url);
    } catch {
      throw new LinkError("That page didn't open. Copy the job post's text and paste it instead.");
    }
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.destroy();
      url = checkLink(new URL(res.headers.location, url).href);
      continue;
    }
    if (status !== 200 || !/html/i.test(res.headers["content-type"] ?? "")) {
      res.destroy();
      throw new LinkError(
        "This site doesn't let other tools read the page. Copy the job post's text and paste it instead.",
      );
    }
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      for await (const chunk of res) {
        size += (chunk as Buffer).length;
        if (size > MAX_BYTES) break;
        chunks.push(chunk as Buffer);
      }
    } catch {
      throw new LinkError("That page stopped loading. Copy the job post's text and paste it instead.");
    }
    const charset = /charset=["']?([\w-]+)/i.exec(res.headers["content-type"] ?? "")?.[1] ?? "utf-8";
    let html: string;
    try {
      html = new TextDecoder(charset).decode(Buffer.concat(chunks));
    } catch {
      html = Buffer.concat(chunks).toString("utf8");
    }
    const text = readJobPage(html);
    if (text.length < 200)
      throw new LinkError("No job details were found on that page. Copy the job post's text and paste it instead.");
    return text;
  }
  throw new LinkError("That link redirects too many times. Copy the job post's text and paste it instead.");
}
