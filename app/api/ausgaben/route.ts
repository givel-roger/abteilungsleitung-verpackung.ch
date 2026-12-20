import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

async function angemeldet(token: string | undefined) {
  if (!token) return false;
  try {
    const sessions = JSON.parse(await fs.readFile(path.join(DATA_DIR, "sessions.json"), "utf-8")) as { token: string; expiresAt: string }[];
    return sessions.some((s) => s.token === token && new Date(s.expiresAt) > new Date());
  } catch { return false; }
}

type MetaKampagne = {
  name?: string;
  insights?: { data?: { spend?: string; account_currency?: string; date_start?: string; date_stop?: string }[] };
};

// Werbeausgaben der Kampagnen dieser Stelle direkt von Meta (nur angemeldet)
export async function GET(req: Request) {
  if (!(await angemeldet(req.headers.get("authorization")?.replace(/^Bearer /, "")))) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const token = process.env.META_ADS_TOKEN;
  const ids = (process.env.META_CAMPAIGN_IDS || "").split(",").map((s) => s.trim()).filter((s) => /^\d+$/.test(s));
  if (!token || ids.length === 0) return NextResponse.json({ eingerichtet: false });

  try {
    const fields = "name,insights.date_preset(maximum){spend,account_currency,date_start,date_stop}";
    const res = await fetch(`https://graph.facebook.com/v23.0/?ids=${ids.join(",")}&fields=${encodeURIComponent(fields)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Meta antwortet mit ${res.status}`);
    const antwort = (await res.json()) as Record<string, MetaKampagne>;

    const kampagnen = Object.values(antwort).map((k) => {
      const zahlen = k.insights?.data?.[0];
      return {
        name: k.name || "Kampagne",
        betrag: Number(zahlen?.spend || 0),
        waehrung: zahlen?.account_currency || "",
        von: zahlen?.date_start || "",
        bis: zahlen?.date_stop || "",
      };
    });
    return NextResponse.json({ eingerichtet: true, kampagnen });
  } catch {
    return NextResponse.json({ eingerichtet: true, error: "Die Ausgaben konnten nicht von Meta geladen werden." }, { status: 502 });
  }
}
