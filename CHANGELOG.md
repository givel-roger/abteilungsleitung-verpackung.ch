# Changelog

## v1.9.0
- Cockpit: Knopf «Senden an …» schickt Bewerbung, Lebenslauf und Unterlagen an eine frei eingegebene E-Mail-Adresse (Anhänge bis ca. 3,8 MB zusammen)

## v1.8.1
- Lebenslauf im Bewerbungsformular jetzt bis 8 MB (Server-Grenze wurde erhöht)

## v1.8.0
- Neue Bewerbungen erhalten automatisch eine E-Mail mit persönlichem Upload-Link für ihre Unterlagen
- Upload-Seite /unterlagen (PDF, Word, JPG, PNG, max. 8 MB pro Datei, 6 Dateien)
- Cockpit: Unterlagen einzeln oder gesammelt anfordern und herunterladen

## v1.7.0
- Cockpit: Ausgaben der Meta-Kampagne und Kosten pro Bewerbung (benötigt META_ADS_TOKEN und META_CAMPAIGN_IDS auf dem Server)

## v1.6.0
- Bewerbungsformular: Lebenslauf freiwillig hochladen (PDF, Word, JPG, PNG, vorerst max. 0,9 MB)
- Cockpit: Lebenslauf herunterladen (nur angemeldet), Löschen entfernt auch die Datei
- Datenschutzerklärung ergänzt
- Sicherheit: fester Zugangsschlüssel für die Bewerbungs-API entfernt, nur noch Cockpit-Anmeldung

## v1.5.1
- Bewerbungs-Mail enthält einen Link zum Cockpit (/cockpit)

## v1.5.0
- Cockpit komplett überarbeitet: Neue Bewerbungen rot markiert, Statusfilter mit Zählern
- Detail-Dialog mit allen Infos: Kontaktdaten, Qualifikationen, Sprachen, Notizen
- Bearbeiten-Button: Vorname, Nachname, E-Mail, Telefon und Notizen direkt im Cockpit ändern
- Löschen-Button mit Bestätigungsdialog
- Beschreibungsbox oben erklärt was das Cockpit ist
- Tabelle: Telefon, Ausbildung, Sprachen als neue Spalten
- API: DELETE-Endpoint und Edit-Felder (editVorname, editNachname, editEmail, editTelefon, notes) hinzugefügt

## v1.4.1
- Fix: DATA_DIR aus Umgebungsvariable lesen statt process.cwd()
- Behebt 500-Fehler im standalone Build (Release-Verzeichnis ist read-only)

## v1.4.0
- Login mit E-Mail + Passwort statt statischem Zugangscode
- Passwort vergessen / zurücksetzen per E-Mail (Brevo)
- Erster Aufruf zeigt Setup-Formular für Admin-Account
- Sichere check-setup Action (kein Dummy-User mehr)
- Session-Token-basierte Authentifizierung (7 Tage gültig)

## v1.3.1
- Logos scharf: optimierte PNGs (600px, unoptimized) statt Next.js-Komprimierung
- 6x kleinere Dateien (59KB statt 395KB) bei voller Retina-Schärfe

## v1.3.0
- Offizielles Bachmann-Logo (PNG mit Schwung) statt Website-SVG
- Pink-Logo in Nav, Footer und Unterseiten (Impressum, Datenschutz)

## v1.2.1
- Logo in Nav und Footer grösser (h-14 statt h-10)
- Nav höher (h-20) mit "Confiserie Bachmann · LUZERN · SEIT 1897" neben Logo
- Footer-Logo ebenfalls vergrössert

## v1.2.0
- Kontakt auf Leadhunter (Irma Eckermann) umgestellt statt Confiserie Bachmann direkt
- Footer: Name, E-Mail, Telefon, Adresse von Leadhunter
- Impressum & Datenschutz: alle Kontaktangaben auf info@leadhunter.ch geändert

## v1.1.1
- Telefonnummer +41 79 419 00 70 im Footer ergänzt

## v1.1.0
- Design auf Confiserie Bachmann CI umgestellt (Logo, Braun/Pink Farben, Playfair Display)
- Logo von confiserie.ch heruntergeladen und eingebunden
- Alle Seiten (Hauptseite, Impressum, Datenschutz) im neuen Design

## v1.0.0
- Stellentrichter für Stv. Abteilungsleitung Verpackung (100%) bei Confiserie Bachmann
- 4-Schritt-Bewerbungsformular mit Scoring-Algorithmus
- Admin-Cockpit für HR
- SSL, Autodeploy auf Server 8

## v1.4.2
- Überall "Yorokobi AG" korrekt geschrieben (Impressum, Datenschutz, Footer)
- Datenschutz-Seite: Adresse und E-Mail aktualisiert

## v1.4.1
- Impressum komplett von kaiten.ch übernommen (yorokobi ag, Adresse, UID, Betriebe)
- Telefonnummer korrigiert: 041 244 99 99
- E-Mail korrigiert: info@yorokobi.ch
- Footer und Structured Data aktualisiert

## v1.4.0
- Alle Bilder komprimiert (~12 MB → ~3 MB, 75% kleiner)
- Dropdown-Select mit Chevron-Pfeil gestylt
- Logo vergrössert (Nav + Footer)

## v1.3.2
- Logo in Navigation und Footer vergrössert

## v1.3.1
- Option "Catering (ohne Koch)" im Anfrageformular ergänzt

## v1.3.0
- Anfrageformular an Yorokobi-Portal angebunden (POST /personal/api/extern/anfrage)
- Anfragen landen direkt im Yorokobi-System unter Rubrik CATERING
- Lokale JSON-Speicherung entfernt

## v1.2.1
- "ab" vor allen Preisangaben ergänzt (ab CHF 12, ab CHF 32, etc.)

## v1.2.0
- Preise auf exakte kaiten.ch-Preise zurückgesetzt (Apéro CHF 12, Lunch CHF 32, Dinner CHF 48, Workshop CHF 125)
- Neue Sektion "Personal & Anfahrt" mit transparenter Kostenaufstellung
- Sushikoch CHF 80/Std., Servicepersonal CHF 60/Std., Kurier CHF 60/Std.
- Kilometerpreis CHF 1.20/km für Anfahrt
- Geschirrpauschale ab CHF 50
- Lieferpauschale durch Kilometerpreis ersetzt

## v1.1.2
- Workshop: Getränke nicht inbegriffen

## v1.1.1
- Workshop-Preis korrigiert (CHF 150/Pers. ab 17 Personen)

## v1.1.0
- Preise +20% über kaiten.ch, Pauschalen für alle Angebote

## v1.0.0
- Erste Version mit Live Catering, Sushi Platten, Workshop
- Anfrageformular, Ablauf, Referenzen
- SSL, Autodeploy auf Server 8
