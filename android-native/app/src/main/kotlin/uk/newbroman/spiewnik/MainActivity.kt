package uk.newbroman.spiewnik

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.view.KeyEvent
import android.view.View
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/*
 * Śpiewnik's Android app (task 23, option 2; Martin 14 Dec 2026). One Activity with a WebView showing the live site
 * (https://spiewnik-72w.pages.dev), so every web release reaches the app at once, as it did with the wrapper. What a WebView doesn't
 * give the site by itself, the app does:
 *  - the supporter purchase, by the Play Billing Library (Billing.kt), not Chrome's Digital Goods API, so the phone's default browser
 *    no longer matters (Martin's phone has Firefox as default: the cause of the missing supporter card);
 *  - Sign in with Google, by Credential Manager (GoogleSignIn.kt): Google refuses its sign-in page inside a WebView;
 *  - links to the site from other apps (email links, shared lists) open here (App Links), and "share to Śpiewnik" opens Add a song;
 *  - reading a line aloud with the phone's own voice (Speech.kt): a WebView has no speechSynthesis;
 *  - hearing the learner with the phone's own speech service, inside the app (Ear.kt);
 *  - the microphone, printing, the share sheet, full-screen video, the back button; other sites open in a browser tab over the app.
 * The page talks to the app through AppBridge.kt, given only to the site's own top-frame pages.
 */
class MainActivity : Activity() {
    lateinit var web: WebView; private set
    private lateinit var root: FrameLayout
    private lateinit var bridge: AppBridge
    private val siteOrigin = "https://${BuildConfig.SITE}"

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#1A2130")) }   // shows behind the status and navigation bars
        web = WebView(this).apply { setBackgroundColor(Color.parseColor("#1A2130")) }
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)
        // Edge to edge on every Android version (15+ forces it), then keep the page clear of the bars, cutout and keyboard (SafeArea.kt)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, root).apply { isAppearanceLightStatusBars = false; isAppearanceLightNavigationBars = false }
        ViewCompat.setOnApplyWindowInsetsListener(root, SafeArea)

        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(false)          // target=_blank opens in this view, through shouldOverrideUrlLoading
            // The page reads the version from here (src/lib/native.js): "SpiewnikApp/<code> (<package>; <name>)"
            userAgentString = "$userAgentString SpiewnikApp/${BuildConfig.VERSION_CODE} ($packageName; ${BuildConfig.VERSION_NAME})"
        }
        // Embedded players (Deezer, Apple Music, Spotify, YouTube) keep their own sign-ins
        CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(web, true) }

        bridge = AppBridge(this)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "SpiewnikApp", setOf(siteOrigin), bridge)
        }
        web.webChromeClient = chrome
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                if (!req.isForMainFrame) return false
                val u = req.url
                if (u.scheme == "https" && u.host == BuildConfig.SITE) return false
                if (u.scheme == packageName) { siteUrlOf(u)?.let { view.loadUrl(it) }; return true }
                openOutside(u); return true
            }
        }
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(startUrl(intent))
        if (android.os.Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
    }

    // ---- where to start: the launcher opens the site's root; a link or a share opens that
    private fun startUrl(i: Intent?): String = linkOf(i) ?: "$siteOrigin/"
    private fun linkOf(i: Intent?): String? {
        if (i == null) return null
        if (i.action == Intent.ACTION_SEND) {
            val text = i.getStringExtra(Intent.EXTRA_TEXT) ?: return null
            val title = i.getStringExtra(Intent.EXTRA_SUBJECT) ?: ""
            return Uri.parse("$siteOrigin/share").buildUpon().appendQueryParameter("title", title).appendQueryParameter("text", text).build().toString()
        }
        val u = i.data ?: return null
        if (u.scheme == "https" && u.host == BuildConfig.SITE) return u.toString()
        if (u.scheme == packageName) return siteUrlOf(u)
        return null
    }
    // uk.newbroman.spiewnik://auth/callback#access_token=… (Google sign-in in a browser tab) → the same on the site, where supabase-js
    // reads the tokens from the address
    private fun siteUrlOf(u: Uri): String? {
        if (u.host != "auth") return null
        val q = u.encodedQuery?.let { "?$it" } ?: ""
        val f = u.encodedFragment?.let { "#$it" } ?: ""
        return "$siteOrigin/auth/callback$q$f"
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); linkOf(intent)?.let { web.loadUrl(it) } }

    // ---- other sites: a browser tab over the app (Custom Tab), in the app's colours
    fun openOutside(u: Uri) {
        try {
            CustomTabsIntent.Builder()
                .setDefaultColorSchemeParams(CustomTabColorSchemeParams.Builder().setToolbarColor(Color.parseColor("#1A2130")).build())
                .build().launchUrl(this, u)
        } catch (_: Exception) {
            try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) {}
        }
    }

    // ---- printing (window.print does nothing in a WebView): Android's print service, on the page as it stands
    fun print(title: String) {
        val pm = getSystemService(PRINT_SERVICE) as PrintManager
        pm.print(title, web.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
    }

    // ---- the microphone (getUserMedia) and full-screen video
    private var fsView: View? = null; private var fsCb: WebChromeClient.CustomViewCallback? = null
    private var micRequest: PermissionRequest? = null
    private val chrome = object : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            runOnUiThread {
                val fromSite = request.origin?.host == BuildConfig.SITE
                if (!fromSite || !request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { request.deny(); return@runOnUiThread }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else { micRequest = request; requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC) }
            }
        }
        override fun onShowCustomView(view: View, callback: CustomViewCallback) {
            if (fsView != null) { callback.onCustomViewHidden(); return }
            fsView = view; fsCb = callback; root.addView(view, FrameLayout.LayoutParams(-1, -1)); bars(false)
        }
        override fun onHideCustomView() { fsView?.let { root.removeView(it) }; fsView = null; fsCb = null; bars(true) }
    }
    private var micThen: ((Boolean) -> Unit)? = null
    /** For Ear.kt: asks for the microphone if need be, then says whether it may be used. */
    fun withMicrophone(then: (Boolean) -> Unit) {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { then(true); return }
        micThen = then; requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), EAR)
    }
    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, res: IntArray) {
        super.onRequestPermissionsResult(code, perms, res)
        if (code == EAR) { val then = micThen; micThen = null; then?.invoke(res.isNotEmpty() && res[0] == PackageManager.PERMISSION_GRANTED); return }
        if (code != MIC) return
        val r = micRequest ?: return; micRequest = null
        if (res.isNotEmpty() && res[0] == PackageManager.PERMISSION_GRANTED) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r.deny()
    }
    @Suppress("DEPRECATION")
    private fun bars(show: Boolean) {
        val c = WindowInsetsControllerCompat(window, root)
        if (show) c.show(WindowInsetsCompat.Type.systemBars())
        else { c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE; c.hide(WindowInsetsCompat.Type.systemBars()) }
    }

    // ---- back: leave full screen, else the page's own history (the site keeps one entry per screen), else close
    private fun back() {
        val cb = fsCb
        if (cb != null) { cb.onCustomViewHidden(); chrome.onHideCustomView(); return }
        if (web.canGoBack()) web.goBack() else finish()
    }
    @Deprecated("Android 12 and older")
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && android.os.Build.VERSION.SDK_INT < 33) { back(); return true }
        return super.onKeyDown(keyCode, event)
    }

    override fun onSaveInstanceState(out: Bundle) { super.onSaveInstanceState(out); web.saveState(out) }
    // "spiewnik-resume": the page learns the app is in front again, e.g. back from Google sign-in in a browser tab
    override fun onResume() { super.onResume(); bridge.resume(); web.onResume(); web.evaluateJavascript("document.dispatchEvent(new Event('spiewnik-resume'))", null) }
    override fun onPause() { super.onPause(); bridge.pause(); web.onPause(); CookieManager.getInstance().flush() }
    override fun onDestroy() { bridge.destroy(); web.destroy(); super.onDestroy() }

    companion object { private const val MIC = 7; private const val EAR = 8 }
}
