import React, { useState } from "react";
import { useT } from "../lib/i18nContext.js";
import { PLAY_URL, notNow, openNewApp, showMovedNotice } from "../lib/moved.js";

// Full-width card at the top of every screen, shown only inside the old Play
// app app.spiewnik.twa (see lib/moved.js for how that is known).
export default function MovedNotice() {
  const t = useT();
  const [open, setOpen] = useState(() => showMovedNotice());
  if (!open) return null;
  return (
    <section className="moved" role="region" aria-labelledby="moved-title">
      <h2 id="moved-title" className="moved-title">{t("movedTitle")}</h2>
      <p className="moved-body">{t("movedBody")}</p>
      <a className="moved-get" href={PLAY_URL} onClick={(e) => { e.preventDefault(); openNewApp(); }}>
        {t("movedGet")}
      </a>
      <p className="moved-then">{t("movedThen")}</p>
      <button type="button" className="moved-later" onClick={() => { notNow(); setOpen(false); }}>
        {t("movedNotNow")}
      </button>
    </section>
  );
}
