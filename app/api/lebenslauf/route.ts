import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { endung, LEBENSLAUF_TYPEN } from "../../../lib/lebenslauf";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

async function readJson<T>(name: string): Promise<T[]> {
  try { return JSON.parse(await fs.readFile(path.join(DATA_DIR, name), "utf-8")); } catch { return []; }
}

// Download nur mit gültiger Cockpit-Sitzung
export async function GET(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const sessions = await readJson<{ token: string; expiresAt: string }>("sessions.json");
  if (!token || !sessions.some((s) => s.token === token && new Date(s.expiresAt) > new Date())) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get("id");
  const bewerbungen = await readJson<{ id: string; lebenslauf?: { datei: string; name: string } }>("bewerbungen.json");
  const cv = bewerbungen.find((b) => b.id === id)?.lebenslauf;
  if (!cv) return NextResponse.json({ error: "Kein Lebenslauf" }, { status: 404 });

  try {
    const inhalt = await fs.readFile(path.join(DATA_DIR, "lebenslaeufe", path.basename(cv.datei)));
    return new NextResponse(inhalt, {
      headers: {
        "Content-Type": LEBENSLAUF_TYPEN[endung(cv.datei)] || "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(cv.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Datei fehlt" }, { status: 404 });
  }
}
