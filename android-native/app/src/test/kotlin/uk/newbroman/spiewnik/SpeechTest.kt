package uk.newbroman.spiewnik

import android.app.Activity
import android.os.Looper
import android.speech.tts.TextToSpeech
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowTextToSpeech
import java.util.Locale

/** Practice → Listen: the phone's voice gets the line, and every failure is answered, so the page can say why there is no sound. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 30, 35])
class SpeechTest {
    private val answers = mutableListOf<Pair<Boolean, Any?>>()
    private val speech = Speech(Robolectric.buildActivity(Activity::class.java).setup().get())
    private fun listen(text: String) = speech.speak(text, "pl-PL", 0.75) { ok, v -> answers.add(ok to v) }
    private fun engine(status: Int) = shadowOf(ShadowTextToSpeech.getLastTextToSpeechInstance()).also { it.onInitListener.onInit(status); idle() }
    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    @Test fun speaksTheNewestLineOnceTheEngineIsReady() {
        ShadowTextToSpeech.addLanguageAvailability(Locale.forLanguageTag("pl-PL"))
        listen("pierwsza"); listen("Dziwny jest ten świat")
        val s = engine(TextToSpeech.SUCCESS)
        assertEquals(listOf("Dziwny jest ten świat"), s.spokenTextList)
        assertEquals(listOf<Pair<Boolean, Any?>>(true to null, true to null), answers)
    }
    @Test fun saysNothingWhileTheAppIsNotInFront() {
        ShadowTextToSpeech.addLanguageAvailability(Locale.forLanguageTag("pl-PL"))
        listen("przed"); speech.pause()
        val s = engine(TextToSpeech.SUCCESS); listen("w tle"); idle()
        assertEquals(emptyList<String>(), s.spokenTextList)
        speech.resume(); listen("po"); idle()
        assertEquals(listOf("po"), s.spokenTextList)
    }
    @Test fun noVoiceForTheLanguage() {
        listen("a"); engine(TextToSpeech.SUCCESS)
        assertEquals(listOf<Pair<Boolean, Any?>>(false to "no_voice"), answers)
    }
    @Test fun noEngineIsReportedAndTriedAgain() {
        listen("a"); val first = ShadowTextToSpeech.getLastTextToSpeechInstance(); engine(TextToSpeech.ERROR)
        assertEquals(listOf<Pair<Boolean, Any?>>(false to "no_engine"), answers)
        listen("b"); assert(ShadowTextToSpeech.getLastTextToSpeechInstance() !== first)
    }
}
