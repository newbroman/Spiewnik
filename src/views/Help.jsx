import React from "react";
import BackButton from "./BackButton.jsx";
import { useT } from "../lib/i18nContext.js";
import { nativeInfo } from "../lib/native.js";

/* global __WEB_VERSION__ */
const WEB_VERSION = typeof __WEB_VERSION__ === "string" ? __WEB_VERSION__ : "dev";

export default function Help({ onBack, onReplayTour }) {
  const t = useT();
  const app = nativeInfo(); // null in a browser
  const items = ["HowItWorks", "Add", "Identify", "Lyrics", "Translate", "Read", "Immersive", "Play", "Practice", "Daily", "Copyright", "Downloads"];
  return (
    <>
      <div className="rbar">
        <BackButton onClick={onBack} />
        <div className="ttl"><h2>{t("help")}</h2><p>{t("helpSub")}</p></div>
      </div>
      <div className="editor">
        {items.map((k, i) => (
          <div className="setcard" key={k} style={{ marginBottom: 12 }}>
            <h3>{i + 1} · {t("help" + k + "H")}</h3>
            <p className="setstate">{t("help" + k + "B")}</p>
          </div>
        ))}
        {onReplayTour && (
          <button className="manuallink" onClick={onReplayTour}>{t("replayTour")}</button>
        )}
        {/* Last on the page: which build this is, e.g. "Play app: 2.0.0 (3) · Website version: ..." */}
        <p className="setstate">
          {app?.versionName && t("aboutWrapper", { w: `${app.versionName} (${app.versionCode})` }) + " · "}
          {t("aboutWeb", { v: WEB_VERSION })}
        </p>
      </div>
    </>
  );
}
