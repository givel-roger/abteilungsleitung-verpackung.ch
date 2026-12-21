"use client";

import { useState, useEffect, useCallback } from "react";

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
  notes?: string;
  lebenslauf?: { datei: string; name: string };
  unterlagen?: { angefragtAm: string; dateien: { name: string }[] };
};

type Ausgaben = {
  eingerichtet?: boolean;
  error?: string;
  kampagnen?: { name: string; betrag: number; waehrung: string; von: string; bis: string }[];
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  neu: { label: "Neu", color: "bg-red-100 text-red-700 border-red-200" },
  kontaktiert: { label: "Kontaktiert", color: "bg-blue-100 text-blue-700 border-blue-200" },
  gespraech: { label: "Gespräch", color: "bg-amber-100 text-amber-700 border-amber-200" },
  eingestellt: { label: "Eingestellt", color: "bg-green-100 text-green-700 border-green-200" },
  abgesagt: { label: "Abgesagt", color: "bg-gray-100 text-gray-500 border-gray-200" },
};

const ERFAHRUNG_LABELS: Record<string, string> = {
  produktion_lebensmittel: "Lebensmittelproduktion",
  produktion_andere: "Andere Produktion",
  logistik_lager: "Logistik / Lager",
  quereinsteiger: "Quereinsteiger",
};

const AUSBILDUNG_LABELS: Record<string, string> = {
  lebensmittel_abgeschlossen: "Lebensmittel abgeschlossen",
  andere_abgeschlossen: "Andere Ausbildung",
  in_ausbildung: "In Ausbildung",
  keine_praxis: "Keine, aber Praxis",
};

const FUEHRUNG_LABELS: Record<string, string> = {
  ja_mehrjaehrig: "Mehrjährig",
  ja_erste: "Erste Erfahrung",
  nein_interesse: "Nein, aber Interesse",
  nein: "Nein",
};

function ScoreBadge({ score }: { score: number }) {
  let color = "bg-red-100 text-red-700 border-red-200";
  if (score >= 70) color = "bg-green-100 text-green-700 border-green-200";
  else if (score >= 50) color = "bg-yellow-100 text-yellow-700 border-yellow-200";
  else if (score >= 30) color = "bg-orange-100 text-orange-700 border-orange-200";
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${color}`}>
      {score}%
    </span>
  );
}

function datum(iso: string) {
  return new Date(iso).toLocaleString("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function Cockpit() {
  const [view, setView] = useState<"loading" | "setup" | "login" | "forgot" | "reset" | "dashboard">("loading");
  const [token, setToken] = useState("");
  const [authName, setAuthName] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [setupName, setSetupName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetToken, setResetToken] = useState("");

  const [data, setData] = useState<Bewerbung[]>([]);
  const [ausgaben, setAusgaben] = useState<Ausgaben | null>(null);
  const [selected, setSelected] = useState<Bewerbung | null>(null);
  const [sortBy, setSortBy] = useState<"score" | "date">("score");
  const [filterStatus, setFilterStatus] = useState<string>("alle");
  const [editing, setEditing] = useState(false);
  const [editVorname, setEditVorname] = useState("");
  const [editNachname, setEditNachname] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editTelefon, setEditTelefon] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [anfrage, setAnfrage] = useState<string[] | null>(null);
  const [anfrageInfo, setAnfrageInfo] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [weiter, setWeiter] = useState<Bewerbung | null>(null);
  const [weiterAn, setWeiterAn] = useState("");
  const [weiterText, setWeiterText] = useState("");
  const [weiterBusy, setWeiterBusy] = useState(false);
  const [weiterInfo, setWeiterInfo] = useState("");

  const api = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json();
  };

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`/api/bewerbung?key=${encodeURIComponent(token)}`);
      if (res.ok) setData(await res.json());
    } catch { /* ignore */ }
    try {
      const res = await fetch("/api/ausgaben", { headers: { Authorization: `Bearer ${token}` } });
      setAusgaben(await res.json());
    } catch { setAusgaben({ error: "Die Ausgaben konnten nicht geladen werden." }); }
  }, [token]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rt = params.get("reset");
    if (rt) { setResetToken(rt); setView("reset"); window.history.replaceState({}, "", "/cockpit"); return; }
    const stored = localStorage.getItem("cockpit_token");
    if (stored) {
      api({ action: "verify", token: stored }).then(r => {
        if (r.success) { setToken(stored); setAuthName(r.name); setView("dashboard"); }
        else { localStorage.removeItem("cockpit_token"); setView("login"); }
      });
    } else { setView("login"); }
  }, []);

  useEffect(() => { if (view === "dashboard" && token) load(); }, [view, token, load]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const r = await api({ action: "login", email: loginEmail, password: loginPassword });
    setBusy(false);
    if (r.success) { setToken(r.token); setAuthName(r.name); localStorage.setItem("cockpit_token", r.token); setView("dashboard"); }
    else {
      if (r.error === "E-Mail oder Passwort falsch.") {
        const sr = await api({ action: "check-setup" });
        if (sr.needsSetup) setView("setup"); else setError(r.error);
      } else setError(r.error);
    }
  }

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const r = await api({ action: "setup", email: loginEmail, name: setupName, password: loginPassword });
    setBusy(false);
    if (r.success) {
      const lr = await api({ action: "login", email: loginEmail, password: loginPassword });
      if (lr.success) { setToken(lr.token); setAuthName(lr.name); localStorage.setItem("cockpit_token", lr.token); setView("dashboard"); }
    } else setError(r.error);
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault(); setError(""); setSuccess(""); setBusy(true);
    await api({ action: "forgot", email: loginEmail }); setBusy(false);
    setSuccess("Falls ein Konto mit dieser E-Mail existiert, wurde ein Reset-Link gesendet.");
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const r = await api({ action: "reset", token: resetToken, password: newPassword });
    setBusy(false);
    if (r.success) { setSuccess("Passwort erfolgreich geändert."); setTimeout(() => setView("login"), 2000); }
    else setError(r.error);
  }

  async function updateBewerbung(id: string, updates: Record<string, unknown>) {
    await fetch(`/api/bewerbung?key=${encodeURIComponent(token)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...updates }),
    });
    load();
  }

  async function deleteBewerbung(id: string) {
    await fetch(`/api/bewerbung?key=${encodeURIComponent(token)}`, {
      method: "DELETE", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setDeleteConfirm(null); setSelected(null); load();
  }

  async function ladeLebenslauf(b: Bewerbung) {
    const res = await fetch(`/api/lebenslauf?id=${encodeURIComponent(b.id)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) { alert("Der Lebenslauf konnte nicht geladen werden. Bitte melde dich neu an."); return; }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = b.lebenslauf?.name || "lebenslauf"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function ladeDatei(id: string, nr: number, name: string) {
    const res = await fetch(`/api/unterlagen?id=${encodeURIComponent(id)}&nr=${nr}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) { alert("Die Datei konnte nicht geladen werden. Bitte melde dich neu an."); return; }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function anfordern(ids: string[]) {
    setAnfrage(null); setSelected(null); setAnfrageInfo("E-Mails werden verschickt …");
    const res = await fetch("/api/unterlagen", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ids }),
    });
    const r = await res.json().catch(() => ({}));
    setAnfrageInfo(res.ok ? `${r.gesendet} E-Mail(s) verschickt${r.fehlgeschlagen ? `, ${r.fehlgeschlagen} fehlgeschlagen` : ""}.` : "Das Verschicken hat nicht geklappt.");
    load();
  }

  function weiterOeffnen(b: Bewerbung) {
    setWeiter(b); setWeiterInfo(""); setWeiterText("");
    setWeiterAn(localStorage.getItem("weiterAn") || "");
  }

  async function weiterSenden() {
    if (!weiter) return;
    setWeiterBusy(true); setWeiterInfo("");
    const res = await fetch("/api/weiterleiten", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: weiter.id, an: weiterAn, nachricht: weiterText }),
    });
    const r = await res.json().catch(() => ({}));
    setWeiterBusy(false);
    if (!res.ok) { setWeiterInfo(r.error || "Das Verschicken hat nicht geklappt."); return; }
    localStorage.setItem("weiterAn", weiterAn.trim());
    setWeiterInfo(`Verschickt an ${weiterAn.trim()} mit ${r.angehaengt} Anhang/Anhängen.${r.nichtAngehaengt?.length ? ` Nicht angehängt (zu gross): ${r.nichtAngehaengt.join(", ")}.` : ""}`);
  }

  function openDetail(b: Bewerbung) {
    setSelected(b); setEditing(false);
    setEditVorname(b.vorname); setEditNachname(b.nachname);
    setEditEmail(b.email); setEditTelefon(b.telefon);
    setEditNotes(b.notes || "");
  }

  function startEdit() {
    if (!selected) return;
    setEditVorname(selected.vorname); setEditNachname(selected.nachname);
    setEditEmail(selected.email); setEditTelefon(selected.telefon);
    setEditNotes(selected.notes || ""); setEditing(true);
  }

  async function saveEdit() {
    if (!selected) return;
    await updateBewerbung(selected.id, { editVorname, editNachname, editEmail, editTelefon, notes: editNotes });
    setSelected({ ...selected, vorname: editVorname, nachname: editNachname, email: editEmail, telefon: editTelefon, notes: editNotes });
    setEditing(false);
  }

  function logout() {
    api({ action: "logout", token }); setToken(""); localStorage.removeItem("cockpit_token"); setView("login");
  }

  if (view === "loading") return <div className="min-h-screen bg-gray-50 flex items-center justify-center"><p className="text-gray-400">Laden...</p></div>;

  if (view === "setup") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
        <form onSubmit={handleSetup} className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Cockpit einrichten</h1>
          <p className="text-gray-500 text-sm mb-6">Erstelle deinen ersten Admin-Account.</p>
          {error && <p className="text-red-600 text-sm mb-4 bg-red-50 p-3 rounded-lg">{error}</p>}
          <input type="text" value={setupName} onChange={e => setSetupName(e.target.value)} placeholder="Dein Name" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-3 focus:outline-none focus:border-blue-500" required />
          <input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder="E-Mail" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-3 focus:outline-none focus:border-blue-500" required />
          <input type="password" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} placeholder="Passwort (min. 6 Zeichen)" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-4 focus:outline-none focus:border-blue-500" required minLength={6} />
          <button type="submit" disabled={busy} className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium hover:bg-gray-800 transition-colors cursor-pointer">{busy ? "..." : "Account erstellen"}</button>
        </form>
      </div>
    );
  }

  if (view === "forgot") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
        <form onSubmit={handleForgot} className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Passwort vergessen</h1>
          <p className="text-gray-500 text-sm mb-6">Gib deine E-Mail ein und wir senden dir einen Reset-Link.</p>
          {error && <p className="text-red-600 text-sm mb-4 bg-red-50 p-3 rounded-lg">{error}</p>}
          {success && <p className="text-green-600 text-sm mb-4 bg-green-50 p-3 rounded-lg">{success}</p>}
          <input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder="E-Mail" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-4 focus:outline-none focus:border-blue-500" required />
          <button type="submit" disabled={busy} className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium hover:bg-gray-800 transition-colors cursor-pointer mb-3">{busy ? "..." : "Reset-Link senden"}</button>
          <button type="button" onClick={() => { setView("login"); setError(""); setSuccess(""); }} className="w-full text-gray-500 text-sm hover:text-gray-700 cursor-pointer">Zurück zum Login</button>
        </form>
      </div>
    );
  }

  if (view === "reset") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
        <form onSubmit={handleReset} className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Neues Passwort</h1>
          <p className="text-gray-500 text-sm mb-6">Wähle ein neues Passwort für dein Konto.</p>
          {error && <p className="text-red-600 text-sm mb-4 bg-red-50 p-3 rounded-lg">{error}</p>}
          {success && <p className="text-green-600 text-sm mb-4 bg-green-50 p-3 rounded-lg">{success}</p>}
          <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Neues Passwort (min. 6 Zeichen)" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-4 focus:outline-none focus:border-blue-500" required minLength={6} />
          <button type="submit" disabled={busy} className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium hover:bg-gray-800 transition-colors cursor-pointer">{busy ? "..." : "Passwort speichern"}</button>
        </form>
      </div>
    );
  }

  if (view === "login") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-5">
        <form onSubmit={handleLogin} className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Cockpit</h1>
          <p className="text-gray-500 text-sm mb-6">Bewerbungen für Stv. Abteilungsleitung Verpackung</p>
          {error && <p className="text-red-600 text-sm mb-4 bg-red-50 p-3 rounded-lg">{error}</p>}
          <input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder="E-Mail" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-3 focus:outline-none focus:border-blue-500" required />
          <input type="password" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} placeholder="Passwort" className="w-full border-2 border-gray-200 rounded-lg px-4 py-3 mb-4 focus:outline-none focus:border-blue-500" required />
          <button type="submit" disabled={busy} className="w-full bg-gray-900 text-white py-3 rounded-lg font-medium hover:bg-gray-800 transition-colors cursor-pointer mb-3">{busy ? "..." : "Anmelden"}</button>
          <button type="button" onClick={() => { setView("forgot"); setError(""); }} className="w-full text-gray-500 text-sm hover:text-gray-700 cursor-pointer">Passwort vergessen?</button>
        </form>
      </div>
    );
  }

  // Dashboard
  const filtered = filterStatus === "alle" ? data : data.filter(d => d.status === filterStatus);
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "score") return b.score - a.score;
    return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
  });

  const stats = {
    total: data.length,
    neu: data.filter(d => d.status === "neu").length,
    avgScore: data.length ? Math.round(data.reduce((s, d) => s + d.score, 0) / data.length) : 0,
    top: data.filter(d => d.score >= 70).length,
  };

  // Alle Kampagnen gehören zum selben Werbekonto, also zur selben Währung
  const kampagnen = ausgaben?.kampagnen || [];
  const waehrung = kampagnen.find(k => k.waehrung)?.waehrung || "CHF";
  const ausgegeben = kampagnen.reduce((s, k) => s + k.betrag, 0);
  const start = kampagnen.map(k => k.von).filter(Boolean).sort()[0];
  const seitStart = start ? data.filter(d => d.timestamp.slice(0, 10) >= start).length : 0;
  const geld = (n: number) => `${waehrung} ${n.toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Noch nie angefragt, noch ohne Unterlagen und noch im Rennen
  const offen = data.filter(d => (d.status === "neu" || d.status === "kontaktiert") && !d.unterlagen && !d.lebenslauf && d.email);

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Bewerbungs-Cockpit</h1>
          <p className="text-xs text-gray-500">Stv. Abteilungsleitung Verpackung · Confiserie Bachmann</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{authName}</span>
          <button onClick={load} className="text-sm text-gray-600 hover:text-gray-900 cursor-pointer">&#8635; Aktualisieren</button>
          <button onClick={logout} className="text-sm text-red-600 hover:text-red-800 cursor-pointer">Abmelden</button>
        </div>
      </nav>

      <div className="max-w-[1400px] mx-auto p-6">
        {/* Beschreibung */}
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
          <p className="text-sm text-blue-900">
            <strong>Bewerbungs-Cockpit</strong> — Hier siehst du alle Bewerbungen, die über die Landingpage eingegangen sind. Neue Bewerbungen sind <span className="text-red-600 font-bold">rot markiert</span> und müssen bearbeitet werden. Du kannst jeden Bewerber kontaktieren, bearbeiten oder löschen. Ändere den Status, um den Fortschritt zu verfolgen.
          </p>
        </div>

        {/* Statistiken */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Total Bewerbungen", val: stats.total, color: "text-gray-900" },
            { label: "Neue", val: stats.neu, color: stats.neu > 0 ? "text-red-600" : "text-gray-400" },
            { label: "Ø Score", val: `${stats.avgScore}%`, color: "text-yellow-600" },
            { label: "Top-Kandidaten (≥70%)", val: stats.top, color: "text-green-600" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl p-5 border border-gray-200">
              <p className="text-xs text-gray-500 mb-1">{s.label}</p>
              <p className={`text-2xl font-bold ${s.color}`}>{s.val}</p>
            </div>
          ))}
        </div>

        {/* Unterlagen anfordern */}
        {(offen.length > 0 || anfrageInfo) && (
          <div className="flex flex-wrap items-center gap-3 mb-6">
            {offen.length > 0 && <button onClick={() => setAnfrage(offen.map(d => d.id))} className="bg-gray-900 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-800 cursor-pointer">Unterlagen anfordern ({offen.length})</button>}
            {anfrageInfo && <p className="text-sm text-gray-600">{anfrageInfo}</p>}
          </div>
        )}

        {/* Werbeausgaben */}
        {ausgaben && (
          <div className="bg-white rounded-xl p-5 border border-gray-200 mb-6">
            <p className="text-xs text-gray-500 mb-1">Ausgaben Meta-Kampagne</p>
            {ausgaben.error ? (
              <p className="text-sm text-red-600">{ausgaben.error}</p>
            ) : !ausgaben.eingerichtet ? (
              <p className="text-sm text-gray-400">Noch nicht eingerichtet: Der Zugang zum Meta-Werbekonto fehlt auf dem Server.</p>
            ) : (
              <>
                <p className="text-2xl font-bold text-gray-900">{geld(ausgegeben)}</p>
                {seitStart > 0 && <p className="text-sm text-gray-600">{geld(ausgegeben / seitStart)} pro Bewerbung ({seitStart} Bewerbungen seit Kampagnenstart, alle Quellen)</p>}
                <ul className="mt-2 space-y-0.5">
                  {kampagnen.map(k => (
                    <li key={k.name} className="text-xs text-gray-500">{k.name}: {geld(k.betrag)}{k.von && ` · ${k.von.split("-").reverse().join(".")} bis ${k.bis.split("-").reverse().join(".")}`}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {/* Filter und Sortierung */}
        <div className="flex flex-wrap items-center justify-between mb-4 gap-3">
          <div className="flex items-center gap-2">
            <p className="text-sm text-gray-600">{sorted.length} Bewerbung{sorted.length !== 1 ? "en" : ""}</p>
            <div className="flex gap-1 ml-3">
              {[{ id: "alle", label: "Alle" }, ...Object.entries(STATUS_LABELS).map(([id, s]) => ({ id, label: s.label }))].map(f => (
                <button key={f.id} onClick={() => setFilterStatus(f.id)}
                  className={`text-xs px-2.5 py-1 rounded-full cursor-pointer transition-colors ${filterStatus === f.id ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                  {f.label}{f.id !== "alle" && ` (${data.filter(d => d.status === f.id).length})`}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setSortBy("score")} className={`text-xs px-3 py-1.5 rounded-full cursor-pointer ${sortBy === "score" ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>Nach Score</button>
            <button onClick={() => setSortBy("date")} className={`text-xs px-3 py-1.5 rounded-full cursor-pointer ${sortBy === "date" ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>Nach Datum</button>
          </div>
        </div>

        {/* Tabelle */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {sorted.length === 0 ? (
            <div className="p-12 text-center text-gray-400">Keine Bewerbungen {filterStatus !== "alle" ? `mit Status "${STATUS_LABELS[filterStatus]?.label}"` : "eingegangen"}.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-left text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">E-Mail</th>
                    <th className="px-4 py-3">Telefon</th>
                    <th className="px-4 py-3">Erfahrung</th>
                    <th className="px-4 py-3">Ausbildung</th>
                    <th className="px-4 py-3">Führung</th>
                    <th className="px-4 py-3">Sprachen</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Datum</th>
                    <th className="px-4 py-3">Aktionen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {sorted.map((b) => {
                    const st = STATUS_LABELS[b.status];
                    return (
                      <tr key={b.id} className={`transition-colors ${b.status === "neu" ? "bg-red-50/40 hover:bg-red-50/70" : "hover:bg-gray-50"}`}>
                        <td className="px-4 py-3"><ScoreBadge score={b.score} /></td>
                        <td className="px-4 py-3 font-medium text-gray-900">{b.vorname} {b.nachname}</td>
                        <td className="px-4 py-3"><a href={`mailto:${b.email}`} className="text-blue-600 hover:underline">{b.email}</a></td>
                        <td className="px-4 py-3">{b.telefon ? <a href={`tel:${b.telefon.replace(/\s/g, "")}`} className="text-blue-600 hover:underline">{b.telefon}</a> : "—"}</td>
                        <td className="px-4 py-3 text-gray-600">{ERFAHRUNG_LABELS[b.erfahrung] || b.erfahrung || "—"}</td>
                        <td className="px-4 py-3 text-gray-600">{AUSBILDUNG_LABELS[b.ausbildung] || b.ausbildung || "—"}</td>
                        <td className="px-4 py-3 text-gray-600">{FUEHRUNG_LABELS[b.fuehrung] || b.fuehrung || "—"}</td>
                        <td className="px-4 py-3 text-gray-600 text-xs">{b.sprachen?.join(", ") || "—"}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st?.color || "bg-gray-100 text-gray-600"}`}>
                            {b.status === "neu" && "● "}{st?.label || b.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">{datum(b.timestamp)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button onClick={() => openDetail(b)} className="text-blue-600 hover:text-blue-800 text-xs cursor-pointer font-medium">Details</button>
                            {b.lebenslauf && <button onClick={() => ladeLebenslauf(b)} className="text-blue-600 hover:text-blue-800 text-xs cursor-pointer font-medium">CV</button>}
                            {b.unterlagen && <span className={`text-xs whitespace-nowrap ${b.unterlagen.dateien.length ? "text-green-700 font-semibold" : "text-gray-400"}`}>{b.unterlagen.dateien.length ? `${b.unterlagen.dateien.length} Datei(en)` : "angefragt"}</span>}
                            <button onClick={() => setDeleteConfirm(b.id)} className="text-red-400 hover:text-red-600 text-xs cursor-pointer">Löschen</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Löschen-Bestätigung */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setDeleteConfirm(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900 mb-2">Bewerbung löschen?</h3>
            <p className="text-sm text-gray-600 mb-5">Diese Bewerbung wird unwiderruflich gelöscht. Dieser Vorgang kann nicht rückgängig gemacht werden.</p>
            <div className="flex gap-3">
              <button onClick={() => deleteBewerbung(deleteConfirm)} className="flex-1 bg-red-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-red-700 cursor-pointer">Ja, löschen</button>
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-200 cursor-pointer">Abbrechen</button>
            </div>
          </div>
        </div>
      )}

      {/* Bestätigung vor dem Verschicken */}
      {anfrage && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={() => setAnfrage(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900 mb-2">Unterlagen anfordern?</h3>
            <p className="text-sm text-gray-600 mb-5">{anfrage.length === 1 ? "Eine Person erhält" : `${anfrage.length} Personen erhalten`} jetzt eine E-Mail mit der Bitte um Lebenslauf und Arbeitszeugnisse.</p>
            <div className="flex gap-3">
              <button onClick={() => anfordern(anfrage)} className="flex-1 bg-gray-900 text-white py-2.5 rounded-lg text-sm font-medium cursor-pointer">Ja, verschicken</button>
              <button onClick={() => setAnfrage(null)} className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg text-sm font-medium cursor-pointer">Abbrechen</button>
            </div>
          </div>
        </div>
      )}

      {/* Bewerbung mit Unterlagen weitersenden */}
      {weiter && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={() => setWeiter(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-gray-900 mb-1">Senden an …</h3>
            <p className="text-sm text-gray-600 mb-4">{weiter.vorname} {weiter.nachname} ({weiter.score}%) mit Angaben, Lebenslauf und allen Unterlagen.</p>
            <label className="text-xs text-gray-500 uppercase tracking-wider">E-Mail-Adresse</label>
            <input type="email" value={weiterAn} onChange={e => setWeiterAn(e.target.value)} placeholder="name@confiserie.ch" className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 mb-3 text-sm focus:outline-none focus:border-blue-500" />
            <label className="text-xs text-gray-500 uppercase tracking-wider">Nachricht (optional)</label>
            <textarea value={weiterText} onChange={e => setWeiterText(e.target.value)} rows={3} className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 mb-3 text-sm focus:outline-none focus:border-blue-500 resize-none" />
            {weiterInfo && <p className="text-sm mb-3 text-gray-800">{weiterInfo}</p>}
            <div className="flex gap-3">
              <button onClick={weiterSenden} disabled={weiterBusy || !weiterAn.trim()} className="flex-1 bg-gray-900 text-white py-2.5 rounded-lg text-sm font-medium cursor-pointer disabled:opacity-50">{weiterBusy ? "Wird verschickt …" : "Jetzt senden"}</button>
              <button onClick={() => setWeiter(null)} className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg text-sm font-medium cursor-pointer">Schliessen</button>
            </div>
          </div>
        </div>
      )}

      {/* Detail-/Bearbeitungsdialog */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-2xl p-8 max-w-lg w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{selected.vorname} {selected.nachname}</h2>
                <p className="text-sm text-gray-500">Score: {selected.score}%</p>
              </div>
              <ScoreBadge score={selected.score} />
            </div>

            {!editing ? (
              <>
                {/* Kontaktdaten */}
                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Kontaktdaten</p>
                  <div className="space-y-1.5">
                    <p className="text-sm"><span className="text-gray-500">E-Mail:</span> <a href={`mailto:${selected.email}`} className="text-blue-600 hover:underline">{selected.email}</a></p>
                    <p className="text-sm"><span className="text-gray-500">Telefon:</span> {selected.telefon ? <a href={`tel:${selected.telefon.replace(/\s/g, "")}`} className="text-blue-600 hover:underline">{selected.telefon}</a> : "—"}</p>
                  </div>
                </div>

                {/* Qualifikationen */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Erfahrung</p>
                    <p className="text-sm font-medium">{ERFAHRUNG_LABELS[selected.erfahrung] || selected.erfahrung || "—"}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Ausbildung</p>
                    <p className="text-sm font-medium">{AUSBILDUNG_LABELS[selected.ausbildung] || selected.ausbildung || "—"}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Führungserfahrung</p>
                    <p className="text-sm font-medium">{FUEHRUNG_LABELS[selected.fuehrung] || selected.fuehrung || "—"}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500">Sprachen</p>
                    <p className="text-sm font-medium">{selected.sprachen?.join(", ") || "—"}</p>
                  </div>
                </div>

                {/* Lebenslauf */}
                <div className="bg-gray-50 rounded-lg p-3 mb-4">
                  <p className="text-xs text-gray-500">Lebenslauf</p>
                  {selected.lebenslauf
                    ? <button onClick={() => ladeLebenslauf(selected)} className="text-sm font-medium text-blue-600 hover:underline cursor-pointer text-left break-all">⬇ {selected.lebenslauf.name}</button>
                    : <p className="text-sm font-medium">—</p>}
                </div>

                {/* Unterlagen */}
                <div className="bg-gray-50 rounded-lg p-3 mb-4">
                  <p className="text-xs text-gray-500">Unterlagen{selected.unterlagen && ` · angefragt am ${datum(selected.unterlagen.angefragtAm)}`}</p>
                  {selected.unterlagen?.dateien.map((d, nr) => (
                    <button key={nr} onClick={() => ladeDatei(selected.id, nr, d.name)} className="block text-sm font-medium text-blue-600 hover:underline cursor-pointer text-left break-all">⬇ {d.name}</button>
                  ))}
                  <button onClick={() => setAnfrage([selected.id])} className="mt-1 text-xs text-gray-600 underline cursor-pointer">{selected.unterlagen ? "Nochmals anfordern" : "Unterlagen anfordern"}</button>
                </div>

                {/* Meta-Info */}
                <div className="bg-gray-50 rounded-lg p-3 mb-4">
                  <p className="text-xs text-gray-500">Eingegangen</p>
                  <p className="text-sm font-medium">{datum(selected.timestamp)}</p>
                </div>

                {/* Notizen */}
                {selected.notes && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                    <p className="text-xs text-yellow-700 uppercase tracking-wider mb-1">Notizen</p>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap">{selected.notes}</p>
                  </div>
                )}

                {/* Status ändern */}
                <div className="mb-5">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Status ändern</p>
                  <div className="flex flex-wrap gap-2">
                    {(["neu", "kontaktiert", "gespraech", "eingestellt", "abgesagt"] as const).map((s) => (
                      <button key={s}
                        onClick={() => { updateBewerbung(selected.id, { status: s }); setSelected({ ...selected, status: s }); }}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors border ${
                          selected.status === s ? STATUS_LABELS[s].color + " ring-2 ring-offset-1 ring-gray-300" : "bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100"
                        }`}>
                        {STATUS_LABELS[s].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Aktionsbuttons */}
                <div className="flex gap-2">
                  <button onClick={() => weiterOeffnen(selected)} className="flex-1 bg-gray-900 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-gray-800 cursor-pointer">Senden an …</button>
                  <button onClick={startEdit} className="flex-1 bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 cursor-pointer">Bearbeiten</button>
                  <button onClick={() => setDeleteConfirm(selected.id)} className="bg-red-50 text-red-600 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-red-100 cursor-pointer border border-red-200">Löschen</button>
                  <button onClick={() => setSelected(null)} className="bg-gray-100 text-gray-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-200 cursor-pointer">Schliessen</button>
                </div>
              </>
            ) : (
              <>
                {/* Bearbeitungsmodus */}
                <div className="space-y-3 mb-5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-gray-500 uppercase tracking-wider">Vorname</label>
                      <input type="text" value={editVorname} onChange={e => setEditVorname(e.target.value)} className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 text-sm focus:outline-none focus:border-blue-500" />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 uppercase tracking-wider">Nachname</label>
                      <input type="text" value={editNachname} onChange={e => setEditNachname(e.target.value)} className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 text-sm focus:outline-none focus:border-blue-500" />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wider">E-Mail</label>
                    <input type="email" value={editEmail} onChange={e => setEditEmail(e.target.value)} className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wider">Telefon</label>
                    <input type="tel" value={editTelefon} onChange={e => setEditTelefon(e.target.value)} className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 text-sm focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="text-xs text-gray-500 uppercase tracking-wider">Notizen</label>
                    <textarea value={editNotes} onChange={e => setEditNotes(e.target.value)} rows={4} placeholder="Interne Notizen zu diesem Bewerber..." className="w-full border-2 border-gray-200 rounded-lg px-3 py-2 mt-1 text-sm focus:outline-none focus:border-blue-500 resize-none" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={saveEdit} className="flex-1 bg-green-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-green-700 cursor-pointer">Speichern</button>
                  <button onClick={() => setEditing(false)} className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-200 cursor-pointer">Abbrechen</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
