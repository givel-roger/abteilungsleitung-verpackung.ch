import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const UNTERLAGEN_DIR = path.join(DATA_DIR, "unterlagen");
const DATA_FILE = path.join(DATA_DIR, "bewerbungen.json");

// Jede Datei wird in Teilen geschickt, die unter der 1-MB-Grenze des Webservers bleiben
export const TEIL_BYTES = 800 * 1024;
export const DATEI_MAX_BYTES = 8 * 1024 * 1024;
export const DATEIEN_MAX = 6;
export const LINK_TAGE = 60;

export type Unterlagen = { token: string; angefragtAm: string; dateien: { datei: string; name: string; am: string }[] };
export type Bewerber = { id: string; vorname: string; email: string; status: string; unterlagen?: Unterlagen };

export async function lesen(): Promise<Bewerber[]> {
  try { return JSON.parse(await fs.readFile(DATA_FILE, "utf-8")); } catch { return []; }
}

// Änderungen nacheinander ausführen, damit sich gleichzeitige Uploads nicht überschreiben
let kette: Promise<unknown> = Promise.resolve();
export function aendern<T>(fn: (alle: Bewerber[]) => T): Promise<T> {
  const lauf = kette.then(async () => {
    const alle = await lesen();
    const ergebnis = fn(alle);
    await fs.writeFile(DATA_FILE, JSON.stringify(alle, null, 2));
    return ergebnis;
  });
  kette = lauf.catch(() => {});
  return lauf;
}

export function linkGueltig(u: Unterlagen) {
  return Date.now() - new Date(u.angefragtAm).getTime() < LINK_TAGE * 86_400_000;
}

export async function mitToken(token: string | null) {
  if (!token) return undefined;
  return (await lesen()).find((b) => b.unterlagen?.token === token && linkGueltig(b.unterlagen));
}

/** Schickt die Bitte um Unterlagen an eine Person. true, wenn Brevo die Mail angenommen hat. */
export async function unterlagenAnfragen(id: string): Promise<boolean> {
  const key = process.env.BREVO_API_KEY;
  const von = process.env.MAIL_FROM;
  const antwortAn = (process.env.MAIL_TO || "").split(",")[0]?.trim();
  if (!key || !von) return false;

  const b = (await lesen()).find((x) => x.id === id);
  if (!b?.email) return false;
  const token = b.unterlagen?.token || randomBytes(24).toString("hex");
  const link = `https://www.abteilungsleitung-verpackung.ch/unterlagen?t=${token}`;
  // Der Name stammt aus einem öffentlichen Formular: nur Buchstaben übernehmen, damit keine Links in die Mail gelangen
  const vorname = b.vorname.replace(/[^\p{L} '’-]/gu, "").trim().slice(0, 40);

  // Zuerst speichern, damit der Link schon gilt, wenn die Mail ankommt
  const vorher = b.unterlagen;
  await aendern((alle) => {
    const x = alle.find((y) => y.id === id);
    if (x) x.unterlagen = { token, angefragtAm: new Date().toISOString(), dateien: x.unterlagen?.dateien || [] };
  });

  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<p>Hallo ${vorname}</p>
<p>Vielen Dank für deine Bewerbung als stv. Abteilungsleitung Verpackung bei der Confiserie Bachmann. Damit wir sie weiter prüfen können, schick uns bitte deinen Lebenslauf und, falls vorhanden, deine Arbeitszeugnisse.</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#351A00;color:#fff;text-decoration:none;border-radius:6px">Unterlagen hochladen</a></p>
<p>Der Link ist persönlich und ${LINK_TAGE} Tage gültig. Du kannst uns die Unterlagen auch als Antwort auf diese E-Mail schicken.</p>
<p>Freundliche Grüsse<br>Irma Eckermann</p></div>`;

  let ok = false;
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Irma Eckermann – Bewerbung Confiserie Bachmann", email: von },
        to: [{ email: b.email }],
        replyTo: antwortAn ? { email: antwortAn } : undefined,
        subject: "Deine Bewerbung bei der Confiserie Bachmann: Unterlagen",
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    ok = res.ok;
  } catch { /* ok bleibt false */ }

  if (!ok) await aendern((alle) => { const x = alle.find((y) => y.id === id); if (x) x.unterlagen = vorher; });
  return ok;
}
