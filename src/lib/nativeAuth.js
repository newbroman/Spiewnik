// ============================================================================
//  Google sign-in inside the Android app (android-native/, task 23).
//
//  Google refuses its sign-in page inside an app's WebView, so:
//   1. the app shows Google's own account sheet (Android Credential Manager)
//      and hands back an ID token; Supabase signs in with it
//      (signInWithIdToken), the same account as the website's Google button;
//   2. if that isn't possible (no Google account on the phone, the app built
//      without the client ID, Play services missing) the usual Google sign-in
//      opens in a browser tab over the app and comes back to the app through
//      uk.newbroman.spiewnik://auth/callback (see MainActivity.kt).
//
//  The nonce: Google gets its SHA-256 (hex), Supabase the raw value, and
//  Supabase checks they match, so a token can't be replayed into a session.
//
//  Resolves to { r: "done" | "outside" | "cancelled" | "error", detail }.
//  Errors are shown, never swallowed (Martin, 14 Dec 2026: "show an error when
//  Google sign-in fails, rather than doing nothing"). Only "no_credential" (no
//  Google account on the phone) goes on to the browser tab. The app sends its
//  error as "code|detail"; 2.0.1 sends the code alone.
// ============================================================================
import { supabase } from "../supabase.js";
import { nativeCall, openOutside } from "./native.js";

export const APP_RETURN = "uk.newbroman.spiewnik://auth/callback";

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function nativeGoogleSignIn() {
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)));
  let token;
  try {
    token = (await nativeCall("googleSignIn", hashed)).idToken;
  } catch (e) {
    const [code, ...rest] = String((e && e.name) || "error").split("|");
    const detail = rest.join("|") || code;
    console.log("native Google sign-in:", code, detail);
    if (code === "cancelled") return { r: "cancelled" };
    if (code !== "no_credential") return { r: "error", detail };
  }
  if (token) {
    const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token, nonce: raw });
    if (!error) return { r: "done" };
    console.log("Supabase refused the Google token:", error.message);
    return { r: "error", detail: error.message };
  }
  // Fallback: Google in a browser tab, back to the app afterwards.
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google", options: { redirectTo: APP_RETURN, skipBrowserRedirect: true },
    });
    if (error || !data || !data.url) throw error || new Error("no url");
    return openOutside(data.url) ? { r: "outside" } : { r: "error", detail: "no browser tab" };
  } catch (e) {
    console.log("Google sign-in in a tab:", e && e.message);
    return { r: "error", detail: (e && e.message) || "" };
  }
}
