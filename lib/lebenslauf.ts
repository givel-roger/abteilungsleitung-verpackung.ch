// Regeln für den Lebenslauf-Upload, von Formular und Server gemeinsam genutzt
// Der Webserver (nginx) nimmt nur rund 1 MB an. Erst nach client_max_body_size 10m erhöhen.
export const LEBENSLAUF_MAX_MB = 0.9;
export const LEBENSLAUF_MAX_BYTES = LEBENSLAUF_MAX_MB * 1024 * 1024;

export const LEBENSLAUF_TYPEN: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

export const LEBENSLAUF_ACCEPT = Object.keys(LEBENSLAUF_TYPEN).map((e) => `.${e}`).join(",");

export function endung(name: string) {
  return name.split(".").pop()?.toLowerCase() || "";
}

/** Fehlermeldung oder null, wenn die Datei in Ordnung ist. */
export function pruefeLebenslauf(datei: { name: string; size: number }): string | null {
  if (!Object.hasOwn(LEBENSLAUF_TYPEN, endung(datei.name))) return "Bitte lade ein PDF, Word-Dokument oder Bild (JPG, PNG) hoch.";
  if (datei.size === 0) return "Die Datei ist leer.";
  if (datei.size > LEBENSLAUF_MAX_BYTES) return `Die Datei ist grösser als ${LEBENSLAUF_MAX_MB} MB.`;
  return null;
}
