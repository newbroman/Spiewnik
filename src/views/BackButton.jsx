import React from "react";
import { useT } from "../lib/i18nContext.js";

// The back button on every page: an arrow AND a word (Martin, 14 Dec 2026: main actions are labelled buttons).
export default function BackButton({ onClick, label }) {
  const t = useT();
  return (
    <button type="button" className="icbtn backbtn" onClick={onClick}>
      <span aria-hidden="true">←</span> {label || t("back")}
    </button>
  );
}
