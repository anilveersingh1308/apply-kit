import { NextResponse, type NextRequest } from "next/server";
import { findForm } from "@/lib/forms/forms";
import { findTool } from "@/lib/tools";

/** Pages are streamed, so by the time one finds out it doesn't exist, "200" has been sent. This answers first. */
export function proxy(req: NextRequest) {
  const [, part, id] = req.nextUrl.pathname.split("/");
  const known = part === "tools" ? findTool(id) : id === "other" || findForm(id);
  return known ? NextResponse.next() : NextResponse.rewrite(new URL("/no-such-page", req.url));
}

export const config = { matcher: ["/tools/:id", "/forms/:id"] };
