import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scryptAsync = promisify(scrypt);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
const RESETS_FILE = path.join(DATA_DIR, "resets.json");

type User = { email: string; name: string; hash: string; createdAt: string };
type Session = { token: string; email: string; expiresAt: string };
type Reset = { token: string; email: string; expiresAt: string };

async function readJson<T>(file: string): Promise<T[]> {
  try { return JSON.parse(await fs.readFile(file, "utf-8")); } catch { return []; }
}
async function writeJson<T>(file: string, data: T[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2));
}

async function hashPw(pw: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(pw, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

async function verifyPw(pw: string, hash: string): Promise<boolean> {
  const [salt, key] = hash.split(":");
  const derived = (await scryptAsync(pw, salt, 64)) as Buffer;
  return timingSafeEqual(derived, Buffer.from(key, "hex"));
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

async function sendResetMail(email: string, name: string, token: string, site: string) {
  const key = process.env.BREVO_API_KEY;
  const von = process.env.MAIL_FROM;
  if (!key || !von) return;

  const link = `${site}/cockpit?reset=${token}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px">
    <p>Hallo ${esc(name)},</p>
    <p>Du hast ein neues Passwort angefordert. Klicke auf den folgenden Link, um dein Passwort zurückzusetzen:</p>
    <p><a href="${esc(link)}" style="display:inline-block;background:#1a1a1a;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Passwort zurücksetzen</a></p>
    <p style="color:#666;font-size:13px">Der Link ist 1 Stunde gültig. Falls du kein neues Passwort angefordert hast, kannst du diese E-Mail ignorieren.</p>
  </div>`;

  await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Bewerbungs-Cockpit", email: von },
      to: [{ email, name }],
      subject: "Passwort zurücksetzen – Bewerbungs-Cockpit",
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(10000),
  });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { action } = body;

  if (action === "login") {
    const { email, password } = body;
    if (!email || !password) return NextResponse.json({ error: "E-Mail und Passwort sind Pflichtfelder." }, { status: 400 });

    const users = await readJson<User>(USERS_FILE);
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase().trim());
    if (!user || !(await verifyPw(password, user.hash))) {
      return NextResponse.json({ error: "E-Mail oder Passwort falsch." }, { status: 401 });
    }

    const token = randomBytes(32).toString("hex");
    const sessions = await readJson<Session>(SESSIONS_FILE);
    sessions.push({ token, email: user.email, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() });
    await writeJson(SESSIONS_FILE, sessions.filter(s => new Date(s.expiresAt) > new Date()));

    return NextResponse.json({ success: true, token, name: user.name, email: user.email });
  }

  if (action === "verify") {
    const { token } = body;
    if (!token) return NextResponse.json({ error: "Kein Token." }, { status: 400 });

    const sessions = await readJson<Session>(SESSIONS_FILE);
    const session = sessions.find(s => s.token === token && new Date(s.expiresAt) > new Date());
    if (!session) return NextResponse.json({ error: "Sitzung abgelaufen." }, { status: 401 });

    const users = await readJson<User>(USERS_FILE);
    const user = users.find(u => u.email === session.email);
    return NextResponse.json({ success: true, name: user?.name || "", email: session.email });
  }

  if (action === "logout") {
    const { token } = body;
    if (token) {
      const sessions = await readJson<Session>(SESSIONS_FILE);
      await writeJson(SESSIONS_FILE, sessions.filter(s => s.token !== token));
    }
    return NextResponse.json({ success: true });
  }

  if (action === "forgot") {
    const { email } = body;
    if (!email) return NextResponse.json({ error: "E-Mail ist ein Pflichtfeld." }, { status: 400 });

    const users = await readJson<User>(USERS_FILE);
    const user = users.find(u => u.email.toLowerCase() === email.toLowerCase().trim());
    if (!user) {
      return NextResponse.json({ success: true });
    }

    const resetToken = randomBytes(32).toString("hex");
    const resets = await readJson<Reset>(RESETS_FILE);
    resets.push({ token: resetToken, email: user.email, expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
    await writeJson(RESETS_FILE, resets.filter(r => new Date(r.expiresAt) > new Date()));

    const origin = req.headers.get("origin") || req.headers.get("referer")?.replace(/\/[^/]*$/, "") || "https://www.abteilungsleitung-verpackung.ch";
    await sendResetMail(user.email, user.name, resetToken, origin).catch(() => {});

    return NextResponse.json({ success: true });
  }

  if (action === "reset") {
    const { token, password } = body;
    if (!token || !password) return NextResponse.json({ error: "Token und Passwort sind Pflichtfelder." }, { status: 400 });
    if (password.length < 6) return NextResponse.json({ error: "Passwort muss mindestens 6 Zeichen haben." }, { status: 400 });

    const resets = await readJson<Reset>(RESETS_FILE);
    const reset = resets.find(r => r.token === token && new Date(r.expiresAt) > new Date());
    if (!reset) return NextResponse.json({ error: "Link abgelaufen oder ungültig." }, { status: 400 });

    const users = await readJson<User>(USERS_FILE);
    const idx = users.findIndex(u => u.email === reset.email);
    if (idx === -1) return NextResponse.json({ error: "Benutzer nicht gefunden." }, { status: 404 });

    users[idx].hash = await hashPw(password);
    await writeJson(USERS_FILE, users);
    await writeJson(RESETS_FILE, resets.filter(r => r.token !== token));

    return NextResponse.json({ success: true });
  }

  if (action === "setup") {
    const users = await readJson<User>(USERS_FILE);
    if (users.length > 0) return NextResponse.json({ error: "Bereits eingerichtet." }, { status: 400 });

    const { email, name, password } = body;
    if (!email || !name || !password) return NextResponse.json({ error: "Alle Felder sind Pflicht." }, { status: 400 });
    if (password.length < 6) return NextResponse.json({ error: "Passwort muss mindestens 6 Zeichen haben." }, { status: 400 });

    const hash = await hashPw(password);
    await writeJson(USERS_FILE, [{ email: email.trim(), name: name.trim(), hash, createdAt: new Date().toISOString() }]);
    return NextResponse.json({ success: true });
  }

  if (action === "add-user") {
    const { token, email, name, password } = body;
    if (!token) return NextResponse.json({ error: "Nicht autorisiert." }, { status: 401 });

    const sessions = await readJson<Session>(SESSIONS_FILE);
    const session = sessions.find(s => s.token === token && new Date(s.expiresAt) > new Date());
    if (!session) return NextResponse.json({ error: "Sitzung abgelaufen." }, { status: 401 });

    if (!email || !name || !password) return NextResponse.json({ error: "Alle Felder sind Pflicht." }, { status: 400 });
    if (password.length < 6) return NextResponse.json({ error: "Passwort muss mindestens 6 Zeichen haben." }, { status: 400 });

    const users = await readJson<User>(USERS_FILE);
    if (users.find(u => u.email.toLowerCase() === email.toLowerCase().trim())) {
      return NextResponse.json({ error: "E-Mail existiert bereits." }, { status: 400 });
    }

    const hash = await hashPw(password);
    users.push({ email: email.trim(), name: name.trim(), hash, createdAt: new Date().toISOString() });
    await writeJson(USERS_FILE, users);
    return NextResponse.json({ success: true });
  }

  if (action === "check-setup") {
    const users = await readJson<User>(USERS_FILE);
    return NextResponse.json({ needsSetup: users.length === 0 });
  }

  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
