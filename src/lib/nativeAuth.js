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
//  Resolves to "done" | "outside" | "cancelled" | "error".
// ============================================================================
import { supabase } from "../supabase.js";
import { nativeCall, openOutside } from "./native.js";

export const APP_RETURN = "uk.newbroman.spiewnik://auth/callback";

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function nativeGoogleSignIn() {
  const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)));
  try {
    const r = await nativeCall("googleSignIn", hashed);
    const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: r.idToken, nonce: raw });
    if (error) throw error;
    return "done";
  } catch (e) {
    if (e && e.name === "cancelled") return "cancelled";
    console.log("native Google sign-in:", e && (e.name + " " + e.message));
  }
  // Fallback: Google in a browser tab, back to the app afterwards.
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google", options: { redirectTo: APP_RETURN, skipBrowserRedirect: true },
    });
    if (error || !data || !data.url) throw error || new Error("no url");
    return openOutside(data.url) ? "outside" : "error";
  } catch (e) {
    console.log("Google sign-in in a tab:", e && e.message);
    return "error";
  }
}
