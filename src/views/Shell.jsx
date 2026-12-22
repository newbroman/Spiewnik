import React from "react";
import { I18n } from "../lib/i18nContext.js";
import { makeT } from "../i18n.js";
import MovedNotice from "./MovedNotice.jsx";

export default function Shell({ lang, children }) {
  return (
    <div className="kl-root">
      <I18n.Provider value={makeT(lang || "English")}>
        <div className="app"><MovedNotice />{children}</div>
      </I18n.Provider>
    </div>
  );
}
