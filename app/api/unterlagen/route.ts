import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { endung, LEBENSLAUF_TYPEN } from "../../../lib/lebenslauf";
import {
  aendern, lesen, mitToken, unterlagenAnfragen,
  DATA_DIR, UNTERLAGEN_DIR, TEIL_BYTES, DATEI_MAX_BYTES, DATEIEN_MAX,
} from "../../../lib/unterlagen";

const fehler = (error: string, status: number) => NextResponse.json({ error }, { status });

async function angemeldet(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return false;
  try {
    const sessions = JSON.parse(await fs.readFile(path.join(DATA_DIR, "sessions.json"), "utf-8")) as { token: string; expiresAt: string }[];
    return sessions.some((s) => s.token === token && new Date(s.expiresAt) > new Date());
  } catch { return false; }
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;

  // Upload-Seite: nur Vorname und eigene Dateinamen
  if (q.has("t")) {
    const b = await mitToken(q.get("t"));
    if (!b) return fehler("Dieser Link ist nicht mehr gültig.", 404);
    return NextResponse.json({ vorname: b.vorname, dateien: b.unterlagen!.dateien.map((d) => d.name) });
  }

  // Download im Cockpit
  if (!(await angemeldet(req))) return fehler("Nicht autorisiert", 401);
  const datei = (await lesen()).find((b) => b.id === q.get("id"))?.unterlagen?.dateien[Number(q.get("nr"))];
  if (!datei) return fehler("Keine Datei", 404);
  try {
    const inhalt = await fs.readFile(path.join(UNTERLAGEN_DIR, path.basename(datei.datei)));
    return new NextResponse(inhalt, {
      headers: {
        "Content-Type": LEBENSLAUF_TYPEN[endung(datei.datei)] || "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(datei.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch { return fehler("Datei fehlt", 404); }
}

// Upload in Teilen: ?t=Token&upload=Kennung&teil=0&von=3&name=datei.pdf
export async function PUT(req: Request) {
  const q = new URL(req.url).searchParams;
  const b = await mitToken(q.get("t"));
  if (!b) return fehler("Dieser Link ist nicht mehr gültig.", 404);

  const upload = q.get("upload") || "";
  const teil = Number(q.get("teil"));
  const von = Number(q.get("von"));
  const name = (q.get("name") || "").slice(-150);
  if (!/^[a-f0-9-]{36}$/.test(upload) || !Number.isInteger(teil) || !Number.isInteger(von) || teil < 0 || teil >= von || von > Math.ceil(DATEI_MAX_BYTES / TEIL_BYTES)) {
    return fehler("Ungültige Anfrage", 400);
  }
  if (!Object.hasOwn(LEBENSLAUF_TYPEN, endung(name))) return fehler("Bitte lade ein PDF, Word-Dokument oder Bild (JPG, PNG) hoch.", 400);
  if (b.unterlagen!.dateien.length >= DATEIEN_MAX) return fehler(`Du hast bereits ${DATEIEN_MAX} Dateien hochgeladen.`, 400);
  if (Number(req.headers.get("content-length")) > TEIL_BYTES) return fehler("Teil zu gross", 413);
  const inhalt = Buffer.from(await req.arrayBuffer());
  if (inhalt.length === 0 || inhalt.length > TEIL_BYTES) return fehler("Teil ungültig", 400);

  // Pro Person ein Zwischenordner, damit abgebrochene Uploads den Server nicht füllen
  const tmp = path.join(UNTERLAGEN_DIR, "teile", b.id);
  if (teil === 0) await fs.rm(tmp, { recursive: true, force: true });
  await fs.mkdir(tmp, { recursive: true });
  await fs.writeFile(path.join(tmp, `${upload}.${teil}`), inhalt, { mode: 0o600 });
  if (teil < von - 1) return NextResponse.json({ success: true });

  let ganz: Buffer;
  try {
    ganz = Buffer.concat(await Promise.all(Array.from({ length: von }, (_, i) => fs.readFile(path.join(tmp, `${upload}.${i}`)))));
  } catch { return fehler("Der Upload ist unvollständig. Bitte versuche es nochmals.", 400); }
  await fs.rm(tmp, { recursive: true, force: true });
  if (ganz.length > DATEI_MAX_BYTES) return fehler("Die Datei ist grösser als 8 MB.", 400);

  const ziel = `${b.id}-${upload}.${endung(name)}`;
  await fs.writeFile(path.join(UNTERLAGEN_DIR, ziel), ganz, { mode: 0o600 });
  await aendern((alle) => {
    alle.find((x) => x.id === b.id)?.unterlagen?.dateien.push({ datei: ziel, name, am: new Date().toISOString() });
  });
  return NextResponse.json({ success: true });
}

// Cockpit: Unterlagen bei den ausgewählten Personen anfordern
export async function POST(req: Request) {
  if (!(await angemeldet(req))) return fehler("Nicht autorisiert", 401);
  const { ids } = await req.json();
  if (!Array.isArray(ids)) return fehler("ids fehlt", 400);
  let gesendet = 0;
  for (const id of ids.slice(0, 200)) if (await unterlagenAnfragen(String(id))) gesendet++;
  return NextResponse.json({ gesendet, fehlgeschlagen: ids.length - gesendet });
}
