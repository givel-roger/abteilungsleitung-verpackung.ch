import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { endung, pruefeLebenslauf, LEBENSLAUF_MAX_BYTES } from "../../../lib/lebenslauf";

import { unterlagenAnfragen, UNTERLAGEN_DIR, type Unterlagen } from "../../../lib/unterlagen";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "bewerbungen.json");
const CV_DIR = path.join(DATA_DIR, "lebenslaeufe");

type Bewerbung = {
  id: string;
  timestamp: string;
  erfahrung: string;
  ausbildung: string;
  fuehrung: string;
  sprachen: string[];
  vorname: string;
  nachname: string;
  email: string;
  telefon: string;
  score: number;
  status: "neu" | "kontaktiert" | "gespraech" | "eingestellt" | "abgesagt";
  lebenslauf?: { datei: string; name: string };
  unterlagen?: Unterlagen;
};

async function readAll(): Promise<Bewerbung[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeAll(data: Bewerbung[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}


function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

async function bewerbungMailSenden(b: Bewerbung) {
  const key = process.env.BREVO_API_KEY;
  const von = process.env.MAIL_FROM;
  const an = (process.env.MAIL_TO || "").split(",").map(s => s.trim()).filter(Boolean);
  if (!key || !von || !an.length) return;

  const felder: [string, string][] = [
    ["Vorname", b.vorname],
    ["Nachname", b.nachname],
    ["E-Mail", b.email],
    ["Telefon", b.telefon],
    ["Erfahrung", b.erfahrung],
    ["Ausbildung", b.ausbildung],
    ["Führungserfahrung", b.fuehrung],
    ["Sprachen", b.sprachen.join(", ")],
    ["Score", String(b.score)],
    ["Lebenslauf", b.lebenslauf ? "Ja, im Cockpit herunterladen" : ""],
  ];

  const zeilen = felder
    .filter(([, v]) => v)
    .map(([l, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5b6068;vertical-align:top">${esc(l)}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`)
    .join("");

  const betreff = `Neue Bewerbung: ${b.vorname} ${b.nachname} – Stv. Abteilungsleitung Verpackung`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px"><p>Neue Bewerbung über abteilungsleitung-verpackung.ch</p><table>${zeilen}</table><p><a href="https://www.abteilungsleitung-verpackung.ch/cockpit" style="display:inline-block;padding:10px 18px;background:#1a1a1a;color:#fff;text-decoration:none;border-radius:6px">Bewerbung im Cockpit öffnen</a></p><p style="color:#5b6068;font-size:12px">ID ${esc(b.id)}, ${esc(b.timestamp)}</p></div>`;

  try {
    await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Verpackung Bewerbung", email: von },
        to: an.map(email => ({ email })),
        replyTo: b.email ? { email: b.email } : undefined,
        subject: betreff,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch { /* best-effort */ }
}

// Meta Conversions API
async function capiLeadSenden(req: Request, eventId: string) {
  const pixelId = "947894408307993";
  const token = process.env.META_CAPI_TOKEN;
  if (!token) return;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  const ua = req.headers.get("user-agent") || "";
  const cookies = req.headers.get("cookie") || "";
  const fbp = (cookies.match(/(?:^|;\s*)_fbp=([^;]+)/) || [])[1] || "";
  const fbc = (cookies.match(/(?:^|;\s*)_fbc=([^;]+)/) || [])[1] || "";
  try {
    await fetch(`https://graph.facebook.com/v23.0/${pixelId}/events?access_token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: [{
          event_name: "Lead",
          event_time: Math.floor(Date.now() / 1000),
          event_id: eventId,
          action_source: "website",
          event_source_url: "https://www.abteilungsleitung-verpackung.ch/",
          user_data: {
            ...(ip ? { client_ip_address: ip } : {}),
            ...(ua ? { client_user_agent: ua } : {}),
            ...(fbp ? { fbp } : {}),
            ...(fbc ? { fbc } : {}),
          },
        }],
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch { /* best-effort */ }
}

export async function POST(req: Request) {
  try {
    let body;
    let datei: File | null = null;
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      // Zu grosse Anfragen ablehnen, bevor sie in den Speicher gelesen werden
      if (Number(req.headers.get("content-length")) > LEBENSLAUF_MAX_BYTES + 100_000) {
        return NextResponse.json({ error: "Die Datei ist zu gross." }, { status: 413 });
      }
      const formData = await req.formData();
      body = JSON.parse(String(formData.get("daten")));
      const feld = formData.get("lebenslauf");
      if (feld instanceof File) datei = feld;
    } else {
      body = await req.json();
    }
    const { erfahrung, ausbildung, fuehrung, sprachen, vorname, nachname, email, telefon, score } = body;

    if (!vorname || !nachname || !email) {
      return NextResponse.json({ error: "Pflichtfelder fehlen." }, { status: 400 });
    }

    const bewerbung: Bewerbung = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      erfahrung: erfahrung || "",
      ausbildung: ausbildung || "",
      fuehrung: fuehrung || "",
      sprachen: sprachen || [],
      vorname,
      nachname,
      email,
      telefon: telefon || "",
      score: typeof score === "number" ? score : 0,
      status: "neu",
    };

    if (datei) {
      const fehler = pruefeLebenslauf(datei);
      if (fehler) return NextResponse.json({ error: fehler }, { status: 400 });
      // Gespeichert wird unter der ID, nie unter dem Namen aus dem Browser
      const ziel = `${bewerbung.id}.${endung(datei.name)}`;
      await fs.mkdir(CV_DIR, { recursive: true });
      await fs.writeFile(path.join(CV_DIR, ziel), Buffer.from(await datei.arrayBuffer()), { mode: 0o600 });
      bewerbung.lebenslauf = { datei: ziel, name: datei.name.slice(-150) };
    }

    const all = await readAll();
    all.push(bewerbung);
    await writeAll(all);

    const eventId = crypto.randomUUID();
    await Promise.allSettled([
      capiLeadSenden(req, eventId),
      bewerbungMailSenden(bewerbung),
      unterlagenAnfragen(bewerbung.id),
    ]);

    return NextResponse.json({ success: true, id: bewerbung.id, eventId });
  } catch {
    return NextResponse.json({ error: "Server-Fehler" }, { status: 500 });
  }
}

const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");

async function checkAuth(key: string | null): Promise<boolean> {
  if (!key) return false;
  try {
    const raw = await fs.readFile(SESSIONS_FILE, "utf-8");
    const sessions = JSON.parse(raw) as { token: string; expiresAt: string }[];
    return sessions.some(s => s.token === key && new Date(s.expiresAt) > new Date());
  } catch { return false; }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const secret = url.searchParams.get("key");

  if (!(await checkAuth(secret))) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const all = await readAll();
  return NextResponse.json(all);
}

export async function PATCH(req: Request) {
  const url = new URL(req.url);
  const secret = url.searchParams.get("key");

  if (!(await checkAuth(secret))) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const body = await req.json();
  const { id, status, editVorname, editNachname, editEmail, editTelefon, notes } = body;
  if (!id) {
    return NextResponse.json({ error: "id ist ein Pflichtfeld" }, { status: 400 });
  }

  const all = await readAll();
  const idx = all.findIndex(b => b.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Bewerbung nicht gefunden" }, { status: 404 });
  }

  if (status) all[idx].status = status;
  if (editVorname !== undefined) all[idx].vorname = editVorname;
  if (editNachname !== undefined) all[idx].nachname = editNachname;
  if (editEmail !== undefined) all[idx].email = editEmail;
  if (editTelefon !== undefined) all[idx].telefon = editTelefon;
  if (notes !== undefined) (all[idx] as Record<string, unknown>).notes = notes;
  await writeAll(all);
  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const secret = url.searchParams.get("key");

  if (!(await checkAuth(secret))) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const { id } = await req.json();
  if (!id) {
    return NextResponse.json({ error: "id ist ein Pflichtfeld" }, { status: 400 });
  }

  const all = await readAll();
  const idx = all.findIndex(b => b.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Bewerbung nicht gefunden" }, { status: 404 });
  }

  const [geloescht] = all.splice(idx, 1);
  await writeAll(all);
  for (const d of geloescht.unterlagen?.dateien || []) {
    await fs.rm(path.join(UNTERLAGEN_DIR, path.basename(d.datei)), { force: true });
  }
  if (geloescht.lebenslauf) {
    await fs.rm(path.join(CV_DIR, path.basename(geloescht.lebenslauf.datei)), { force: true });
  }
  return NextResponse.json({ success: true });
}
