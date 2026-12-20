"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const TEIL = 800 * 1024;
const MAX = 8 * 1024 * 1024;

export default function Upload() {
  const [token, setToken] = useState("");
  const [person, setPerson] = useState<{ vorname: string; dateien: string[] } | null>(null);
  const [meldung, setMeldung] = useState("");
  const [laeuft, setLaeuft] = useState("");

  async function laden(t: string) {
    const res = await fetch(`/api/unterlagen?t=${encodeURIComponent(t)}`);
    if (res.ok) setPerson(await res.json());
    else setMeldung("Dieser Link ist nicht mehr gültig. Antworte bitte einfach auf unsere E-Mail.");
  }

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") || "";
    setToken(t);
    laden(t);
  }, []);

  async function hochladen(dateien: File[]) {
    setMeldung("");
    for (const datei of dateien) {
      if (datei.size > MAX) { setMeldung(`${datei.name} ist grösser als 8 MB.`); continue; }
      setLaeuft(datei.name);
      const upload = crypto.randomUUID();
      const von = Math.max(1, Math.ceil(datei.size / TEIL));
      try {
        for (let teil = 0; teil < von; teil++) {
          const q = new URLSearchParams({ t: token, upload, teil: String(teil), von: String(von), name: datei.name });
          const res = await fetch(`/api/unterlagen?${q}`, { method: "PUT", body: datei.slice(teil * TEIL, (teil + 1) * TEIL) });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
        }
      } catch (e) {
        setMeldung((e as Error).message || "Das Hochladen hat nicht geklappt. Bitte versuche es nochmals.");
      }
    }
    setLaeuft("");
    laden(token);
  }

  return (
    <main className="min-h-screen bg-warm flex items-center justify-center p-5">
      <div className="bg-white border border-border rounded-2xl p-8 w-full max-w-md">
        <h1 className="text-2xl font-bold text-foreground mb-3">Deine Unterlagen</h1>
        {person && (
          <>
            <p className="text-muted mb-5">Hallo {person.vorname}, lade hier deinen Lebenslauf und, falls vorhanden, deine Arbeitszeugnisse hoch.</p>
            <input type="file" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" disabled={!!laeuft}
              onChange={(e) => { hochladen(Array.from(e.target.files || [])); e.target.value = ""; }}
              className="w-full border-2 border-dashed border-border rounded-lg p-4 text-sm" />
            <p className="text-xs text-muted mt-2">PDF, Word, JPG oder PNG, höchstens 8 MB pro Datei.</p>
            {laeuft && <p className="text-sm text-muted mt-4">{laeuft} wird hochgeladen …</p>}
            {person.dateien.length > 0 && (
              <div className="mt-5">
                <p className="text-sm font-semibold text-foreground mb-1">Angekommen:</p>
                <ul className="text-sm text-muted">{person.dateien.map((n, i) => <li key={i}>✓ {n}</li>)}</ul>
              </div>
            )}
          </>
        )}
        {meldung && <p className="text-sm text-red-600 mt-4">{meldung}</p>}
        <p className="text-xs text-muted mt-6"><Link href="/datenschutz" className="underline">Datenschutzerklärung</Link></p>
      </div>
    </main>
  );
}
