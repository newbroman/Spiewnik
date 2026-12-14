import React from "react";
import { useT } from "../lib/i18nContext.js";

// The back button on every page: just an arrow (Martin, 14 Dec 2026, 20:37), 48×48 px, named "Back" for screen readers.
export default function BackButton({ onClick, label }) {
  const t = useT();
  const name = label || t("back");
  return (
    <button type="button" className="icbtn backbtn" onClick={onClick} aria-label={name} title={name}>
      <span aria-hidden="true">←</span>
    </button>
  );
}
