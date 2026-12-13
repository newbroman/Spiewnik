import React from "react";
import { useT } from "../lib/i18nContext.js";

// "The website stops outside the Play app" (Martin, 10 Dec 2026; kept 12 Dec).
// Shown instead of the whole app in any browser that isn't the Play app (see
// webGateOn() in lib/local.js). Password-reset links still reach their own
// screen first; sign-up confirmations still confirm the account in the background.
export const PLAY_URL = "https://play.google.com/store/apps/details?id=uk.newbroman.spiewnik";

export default function GetTheApp() {
  const t = useT();
  return (
    <div className="lock">
      <div className="lockcard">
        <div className="eyebrow">{t("tagline")}</div>
        <h1>Śpiewnik</h1>
        <p>{t("gateBody")}</p>
        <a className="gateplay" href={PLAY_URL} rel="noreferrer">{t("gateBtn")}</a>
        <p className="googlenote">{t("gateNote")}</p>
        <p className="googlenote"><a href="/privacy">{t("gatePrivacy")}</a> · <a href="/delete-account">{t("gateDelete")}</a></p>
      </div>
    </div>
  );
}
