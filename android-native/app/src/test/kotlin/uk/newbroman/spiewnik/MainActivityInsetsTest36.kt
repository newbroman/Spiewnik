package uk.newbroman.spiewnik

import android.os.Build
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** As MainActivityInsetsTest, on Android 16 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])   // its own JVM: Robolectric 4.16 can load the native runtime once per JVM after an older SDK
class MainActivityInsetsTest36 {
    @Suppress("DEPRECATION")
    @Test fun pageSitsBelowStatusBarAndAboveNavBar() {
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        val root = a.web.parent as FrameLayout
        val i = if (Build.VERSION.SDK_INT >= 30)
            WindowInsetsCompat.Builder().setInsets(Type.statusBars(), Insets.of(0, 63, 0, 0)).setInsets(Type.navigationBars(), Insets.of(0, 0, 0, 126)).build()
        else WindowInsetsCompat.Builder().setSystemWindowInsets(Insets.of(0, 63, 0, 126)).build()
        ViewCompat.dispatchApplyWindowInsets(root, i)
        assertEquals(63, root.paddingTop); assertEquals(126, root.paddingBottom)
        val mode = a.window.attributes.softInputMode and WindowManager.LayoutParams.SOFT_INPUT_MASK_ADJUST
        assertEquals("adjustResize, so Android 7-10 report the keyboard", WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE, mode)
        assertTrue("WebView fills the padded parent", a.web.layoutParams.height == FrameLayout.LayoutParams.MATCH_PARENT)
    }
}
