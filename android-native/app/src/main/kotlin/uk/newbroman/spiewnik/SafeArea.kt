package uk.newbroman.spiewnik

import android.os.Build
import android.view.View
import androidx.core.graphics.Insets
import androidx.core.view.OnApplyWindowInsetsListener
import androidx.core.view.WindowInsetsCompat

/**
 * Keeps the page clear of the status bar, the navigation bar, a camera cutout and the keyboard (Martin, 14 Dec 2026: on Android 16
 * the clock overlapped "← Back" on Add a song). From Android 15 an app targeting SDK 35+ is drawn edge to edge whatever it asks, so
 * the app now draws edge to edge on every version and pads the WebView's parent by these insets itself. The insets are consumed
 * here, so the page's CSS safe-area values stay 0 and nothing is padded twice. With the keyboard open, the bottom padding is the
 * keyboard's height, so the WebView shrinks and Chromium scrolls the focused field into view.
 * Hidden bars (full-screen video) report 0, so the video fills the screen apart from a cutout.
 */
object SafeArea : OnApplyWindowInsetsListener {
    private val BARS = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()

    fun padding(insets: WindowInsetsCompat): Insets {
        val cutout = insets.displayCutout?.let { Insets.of(it.safeInsetLeft, it.safeInsetTop, it.safeInsetRight, it.safeInsetBottom) } ?: Insets.NONE
        if (Build.VERSION.SDK_INT < 30) {
            // Android 7-10 report one "system window" inset: the bars, plus the keyboard when it is open (adjustResize, manifest)
            @Suppress("DEPRECATION") return Insets.max(insets.systemWindowInsets, cutout)
        }
        val bars = insets.getInsets(BARS)
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        return Insets.max(Insets.max(bars, cutout), Insets.of(0, 0, 0, ime.bottom))
    }

    override fun onApplyWindowInsets(v: View, insets: WindowInsetsCompat): WindowInsetsCompat {
        val p = padding(insets)
        v.setPadding(p.left, p.top, p.right, p.bottom)
        return WindowInsetsCompat.CONSUMED
    }
}
