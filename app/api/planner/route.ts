import { neon } from "@neondatabase/serverless";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const sql = () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url, { fetchOptions: { cache: "no-store" } });
};

function authorized(request: NextRequest) {
  const expected = process.env.PLANNER_PASSCODE;
  const supplied = request.headers.get("x-passcode") ?? "";
  const a = Buffer.from(expected ?? "");
  const b = Buffer.from(supplied);
  const matches = Boolean(expected && supplied && a.length === b.length && timingSafeEqual(a, b));

  console.info("[planner-auth]", {
    expectedConfigured: Boolean(expected),
    expectedLength: a.length,
    suppliedPresent: Boolean(supplied),
    suppliedLength: b.length,
    matches,
  });

  return matches;
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return unauthorized();

  try {
    const db = sql();
    const rows = await db`SELECT data, updated_at FROM planner_state WHERE id = 'operator-era-2027' LIMIT 1`;
    return NextResponse.json(
      { data: rows[0]?.data ?? {}, updatedAt: rows[0]?.updated_at ?? null },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Planner load failed", error);
    return NextResponse.json({ error: "Could not load planner data" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  if (!authorized(request)) return unauthorized();

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 1_000_000) {
    return NextResponse.json({ error: "Planner data is too large" }, { status: 413 });
  }

  try {
    const data: unknown = await request.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return NextResponse.json({ error: "Expected a JSON object" }, { status: 400 });
    }

    const db = sql();
    await db`
      INSERT INTO planner_state (id, data, updated_at)
      VALUES ('operator-era-2027', ${JSON.stringify(data)}::jsonb, NOW())
      ON CONFLICT (id)
      DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
    `;

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Planner save failed", error);
    return NextResponse.json({ error: "Could not save planner data" }, { status: 500 });
  }
}
