package uk.newbroman.spiewnik

import android.content.Intent
import android.net.Uri
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import org.json.JSONArray
import org.json.JSONObject

/*
 * The page's way into the app: window.SpiewnikApp (src/lib/native.js). Android's web-message listener gives it only to pages from the
 * site's own origin in the top frame (MainActivity passes the allowed origin), and this class checks both again, so an embedded player
 * can never start a purchase or ask for a Google sign-in.
 *
 * The page sends {id, m, a: [args]}; the answer is {id, ok, v | err}.
 *   billingDetails([ids])   → [{itemId, title, description, price: {currency, value}}]
 *   billingPurchases()      → [{itemId, purchaseToken}]   (PURCHASED ones only)
 *   billingBuy(sku)         → {purchaseToken} | {pending: true} | {} (already owned); err "AbortError" when cancelled
 *   googleSignIn(nonceHash) → {idToken}; err "cancelled" | "no_credential" | "unavailable" | …
 *   speak(text, lang, rate)  → null once the phone's voice starts; err "no_engine" | "no_voice" | "speech_failed" (Speech.kt, from 2.0.4)
 *   speakStop() → null
 *   listen(lang, [right answers]) → {id, ev: "ready"} when to speak (only if the second is given, from 2.0.6), then [texts], best first; err "denied" | "silence" | "network" | "no_service" | "cancelled" (Ear.kt, from 2.0.5)
 *   listenFinish(), listenCancel() → null
 *   openExternal(url), print(title), share(title, text, url) → null
 */
class AppBridge(private val a: MainActivity) : WebViewCompat.WebMessageListener {
    private val billing = Billing(a)
    private val google = GoogleSignIn(a)
    private val speech = Speech(a)
    private val ear = Ear(a)

    override fun onPostMessage(view: WebView, message: WebMessageCompat, sourceOrigin: Uri, isMainFrame: Boolean, reply: JavaScriptReplyProxy) {
        if (!isMainFrame || sourceOrigin.scheme != "https" || sourceOrigin.host != BuildConfig.SITE) return
        val msg = try { JSONObject(message.data ?: return) } catch (_: Exception) { return }
        val id = msg.optString("id"); val args = msg.optJSONArray("a") ?: JSONArray()
        val done = { ok: Boolean, v: Any? ->
            val o = JSONObject().put("id", id).put("ok", ok)
            if (ok) o.put("v", v ?: JSONObject.NULL) else o.put("err", v?.toString() ?: "error")
            a.runOnUiThread { try { reply.postMessage(o.toString()) } catch (_: Exception) {} }
        }
        try {
            when (msg.optString("m")) {
                "billingDetails" -> billing.details(jsonList(args.optJSONArray(0)), done)
                "billingPurchases" -> billing.purchases(done)
                "billingBuy" -> billing.buy(args.optString(0), done)
                "googleSignIn" -> google.signIn(args.optString(0), done)
                "speak" -> speech.speak(args.optString(0), args.optString(1), args.optDouble(2, 1.0), done)
                "speakStop" -> { speech.stop(); done(true, null) }
                "listen" -> {
                    speech.stop()
                    val ready = { if (args.length() > 1) try { reply.postMessage(JSONObject().put("id", id).put("ev", "ready").toString()) } catch (_: Exception) {} }
                    ear.listen(args.optString(0), jsonList(args.optJSONArray(1)), ready) { ok, v -> done(ok, if (v is List<*>) JSONArray(v) else v) }
                }
                "listenFinish" -> { ear.finish(); done(true, null) }
                "listenCancel" -> { ear.cancel(); done(true, null) }
                "openExternal" -> {
                    val u = Uri.parse(args.optString(0))
                    if (u.scheme == "https" || u.scheme == "http") { a.openOutside(u); done(true, null) } else done(false, "bad url")
                }
                "print" -> { a.print(args.optString(0).ifBlank { "Śpiewnik" }); done(true, null) }
                "share" -> {
                    val title = args.optString(0); val text = args.optString(1); val url = args.optString(2)
                    val i = Intent(Intent.ACTION_SEND).setType("text/plain")
                        .putExtra(Intent.EXTRA_TEXT, listOf(text, url).filter { it.isNotBlank() }.joinToString("\n"))
                    if (title.isNotBlank()) i.putExtra(Intent.EXTRA_SUBJECT, title)
                    a.startActivity(Intent.createChooser(i, title.ifBlank { null })); done(true, null)
                }
                else -> done(false, "NotSupportedError")
            }
        } catch (e: Exception) { done(false, e.javaClass.simpleName) }
    }

    private fun jsonList(j: JSONArray?): List<String> = if (j == null) emptyList() else (0 until j.length()).map { j.getString(it) }

    fun pause() { speech.pause(); ear.pause() }
    fun resume() { speech.resume() }
    fun destroy() { ear.cancel(); billing.destroy(); speech.destroy() }
}
