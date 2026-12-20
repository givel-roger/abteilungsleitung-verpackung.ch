import type { Metadata } from "next";
import Upload from "./upload";

export const metadata: Metadata = { title: "Unterlagen hochladen – Confiserie Bachmann", robots: { index: false, follow: false } };

export default function Seite() {
  return <Upload />;
}
