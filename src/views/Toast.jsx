import React from "react";

export default function Toast({ toast }) {
  // Always on the page, so a screen reader hears each new message.
  return <div role="status" aria-live="polite" className={"kl-toast" + (toast ? " show" : "")}>{toast}</div>;
}
