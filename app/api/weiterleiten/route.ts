import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { UNTERLAGEN_DIR, DATA_DIR } from "../../../lib/unterlagen";

const fehler = (error: string, status: number) => NextResponse.json({ error }, { status });
const MAX_ANHANG_BYTES = 3_800_000; // Brevo erlaubt rund 4 MB Anhänge pro Mail
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function angemeldet(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return false;
  try {
    const sessions = JSON.parse(await fs.readFile(path.join(DATA_DIR, "sessions.json"), "utf-8")) as { token: string; expiresAt: string }[];
    return sessions.some((s) => s.token === token && new Date(s.expiresAt) > new Date());
  } catch { return false; }
}

type Datei = { datei: string; name: string };
type Person = {
  id: string; vorname: string; nachname: string; email: string; telefon: string; score: number;
  erfahrung: string; ausbildung: string; fuehrung: string; sprachen: string[];
  lebenslauf?: Datei; unterlagen?: { dateien: Datei[] };
};

// Cockpit: Bewerbung samt Unterlagen an eine E-Mail-Adresse schicken (z. B. Bachmann)
export async function POST(req: Request) {
  if (!(await angemeldet(req))) return fehler("Nicht autorisiert", 401);
  const { id, an, nachricht } = await req.json();
  const empfaenger = String(an || "").trim();
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(empfaenger)) return fehler("Bitte eine gültige E-Mail-Adresse eingeben.", 400);

  const key = process.env.BREVO_API_KEY;
  const von = process.env.MAIL_FROM;
  if (!key || !von) return fehler("Mailversand ist auf dem Server nicht eingerichtet.", 500);

  let alle: Person[] = [];
  try { alle = JSON.parse(await fs.readFile(path.join(DATA_DIR, "bewerbungen.json"), "utf-8")); } catch { /* leer */ }
  const b = alle.find((x) => x.id === id);
  if (!b) return fehler("Bewerbung nicht gefunden.", 404);

  // Anhänge: Lebenslauf aus dem Formular, dann die hochgeladenen Unterlagen
  const quellen: { pfad: string; name: string }[] = [];
  if (b.lebenslauf) quellen.push({ pfad: path.join(DATA_DIR, "lebenslaeufe", path.basename(b.lebenslauf.datei)), name: b.lebenslauf.name });
  for (const d of b.unterlagen?.dateien || []) quellen.push({ pfad: path.join(UNTERLAGEN_DIR, path.basename(d.datei)), name: d.name });

  const anhaenge: { name: string; content: string }[] = [];
  const nichtAngehaengt: string[] = [];
  let summe = 0;
  for (const q of quellen) {
    try {
      const inhalt = await fs.readFile(q.pfad);
      if (summe + inhalt.length > MAX_ANHANG_BYTES) { nichtAngehaengt.push(q.name); continue; }
      summe += inhalt.length;
      anhaenge.push({ name: q.name.replace(/[\\/:*?"<>|]/g, "_"), content: inhalt.toString("base64") });
    } catch { nichtAngehaengt.push(q.name); }
  }

  const zeile = (k: string, v: string) => `<tr><td style="padding:3px 12px 3px 0;color:#666">${k}</td><td style="padding:3px 0"><b>${esc(v || "—")}</b></td></tr>`;
  const text = String(nachricht || "").slice(0, 3000);
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
${text ? `<p style="white-space:pre-wrap">${esc(text)}</p>` : "<p>Guten Tag<br>Hier eine Bewerbung für die Stelle bei der Confiserie Bachmann.</p>"}
<table style="border-collapse:collapse;margin:12px 0">
${zeile("Name", `${b.vorname} ${b.nachname}`)}${zeile("E-Mail", b.email)}${zeile("Telefon", b.telefon)}
${zeile("Passung (Score)", `${b.score}%`)}${zeile("Erfahrung", b.erfahrung)}${zeile("Ausbildung", b.ausbildung)}${zeile("Führung", b.fuehrung)}${zeile("Sprachen", (b.sprachen || []).join(", "))}
</table>
<p>${anhaenge.length ? `Angehängt: ${anhaenge.map((a) => esc(a.name)).join(", ")}.` : "Es sind noch keine Unterlagen eingegangen."}${nichtAngehaengt.length ? ` Wegen der Grösse nicht angehängt: ${nichtAngehaengt.map(esc).join(", ")}.` : ""}</p>
<p>Freundliche Grüsse<br>Irma Eckermann</p></div>`;

  const antwortAn = (process.env.MAIL_TO || "").split(",")[0]?.trim();
  let ok = false;
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Irma Eckermann – Bewerbung Confiserie Bachmann", email: von },
        to: [{ email: empfaenger }],
        replyTo: antwortAn ? { email: antwortAn } : undefined,
        subject: `Bewerbung: ${b.vorname} ${b.nachname} (${b.score}%)`,
        htmlContent: html,
        attachment: anhaenge.length ? anhaenge : undefined,
      }),
      signal: AbortSignal.timeout(30000),
    });
    ok = res.ok;
  } catch { /* ok bleibt false */ }
  if (!ok) return fehler("Die E-Mail konnte nicht verschickt werden.", 502);
  return NextResponse.json({ success: true, angehaengt: anhaenge.length, nichtAngehaengt });
}
