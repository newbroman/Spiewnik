package uk.newbroman.spiewnik

import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.view.View
import android.widget.FrameLayout
import androidx.core.graphics.Insets
import androidx.core.view.DisplayCutoutCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import org.robolectric.RuntimeEnvironment
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * The page must sit clear of the status bar, navigation bar, cutout and keyboard on Android 7 to 16 (Martin, 14 Dec: on Android 16
 * the clock overlapped "← Back"). Runs Android's own inset code for each version; sizes are in pixels at 2.625x (a typical phone).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 26, 28, 29, 30, 35, 36])
class SafeAreaTest {
    private val status = 63; private val nav = 126; private val gestureNav = 42; private val cutout = 84; private val keyboard = 840

    /** Insets as each Android version delivers them: 11+ by type; 7-10 as one system-window inset that includes an open keyboard. */
    @Suppress("DEPRECATION")
    private fun insets(bars: Insets, cut: Insets = Insets.NONE, ime: Insets = Insets.NONE): WindowInsetsCompat {
        val sdk = Build.VERSION.SDK_INT
        val b = WindowInsetsCompat.Builder()
        if (sdk >= 30) {
            b.setInsets(Type.statusBars(), Insets.of(0, bars.top, 0, 0))
                .setInsets(Type.navigationBars(), Insets.of(bars.left, 0, bars.right, bars.bottom))
                .setInsets(Type.ime(), ime)
        } else {
            b.setSystemWindowInsets(Insets.of(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom)))
        }
        if (cut != Insets.NONE && sdk >= 29) {
            b.setDisplayCutout(DisplayCutoutCompat(Rect(cut.left, cut.top, cut.right, cut.bottom), listOf(Rect(0, 0, maxOf(cut.left, 1), maxOf(cut.top, 1)))))
        }
        return b.build()
    }
    /** Cutouts from Android 10 here: 7-8 have none; on 9 the compat builder can't attach one, and Android 9's default cutout mode
     *  keeps the window out of a cutout in landscape anyway */
    private fun cut(c: Insets) = if (Build.VERSION.SDK_INT >= 29) c else Insets.NONE

    /** A parent with the app's listener and a child standing in for the WebView: returns the parent's padding and what the child got. */
    private fun apply(i: WindowInsetsCompat): Pair<Insets, Insets?> {
        val ctx = RuntimeEnvironment.getApplication() as Context
        val root = FrameLayout(ctx); val child = View(ctx); root.addView(child)
        var childGot: Insets? = null
        ViewCompat.setOnApplyWindowInsetsListener(child) { _, ins -> childGot = ins.getInsets(Type.systemBars() or Type.displayCutout() or Type.ime()); ins }
        ViewCompat.setOnApplyWindowInsetsListener(root, SafeArea)
        ViewCompat.dispatchApplyWindowInsets(root, i)
        return Insets.of(root.paddingLeft, root.paddingTop, root.paddingRight, root.paddingBottom) to childGot
    }

    @Test fun portrait_threeButtonNav() {
        val (pad, child) = apply(insets(Insets.of(0, status, 0, nav)))
        assertEquals(Insets.of(0, status, 0, nav), pad)
        assertEquals("the page gets no insets of its own, so nothing is padded twice", Insets.NONE, child ?: Insets.NONE)
    }

    @Test fun portrait_gestureNav_cutoutInStatusBar() {
        val (pad, _) = apply(insets(Insets.of(0, status, 0, gestureNav), cut = Insets.of(0, status, 0, 0)))
        assertEquals(Insets.of(0, status, 0, gestureNav), pad)
    }

    @Test fun landscape_navOnRight_cutoutOnLeft() {
        val (pad, _) = apply(insets(Insets.of(0, status, nav, 0), cut = Insets.of(cutout, 0, 0, 0)))
        assertEquals(Insets.of(cut(Insets.of(cutout,0,0,0)).left, status, nav, 0), pad)
    }

    @Test fun keyboardOpen_portrait() {
        val (pad, _) = apply(insets(Insets.of(0, status, 0, nav), ime = Insets.of(0, 0, 0, keyboard)))
        assertEquals("the bottom is the keyboard, not keyboard + nav bar", Insets.of(0, status, 0, keyboard), pad)
    }

    @Test fun keyboardOpen_landscape() {
        val (pad, _) = apply(insets(Insets.of(0, status, nav, 0), cut = Insets.of(cutout, 0, 0, 0), ime = Insets.of(0, 0, 0, 500)))
        assertEquals(Insets.of(cut(Insets.of(cutout,0,0,0)).left, status, nav, 500), pad)
    }

    @Test fun keyboardClosedAgain() {
        val ctx = RuntimeEnvironment.getApplication() as Context
        val root = FrameLayout(ctx); ViewCompat.setOnApplyWindowInsetsListener(root, SafeArea)
        ViewCompat.dispatchApplyWindowInsets(root, insets(Insets.of(0, status, 0, nav), ime = Insets.of(0, 0, 0, keyboard)))
        ViewCompat.dispatchApplyWindowInsets(root, insets(Insets.of(0, status, 0, nav)))
        assertEquals(nav, root.paddingBottom)
    }

    @Test fun fullScreenVideo_barsHidden() {
        val (pad, _) = apply(insets(Insets.NONE))
        assertEquals(Insets.NONE, pad)
    }
}
