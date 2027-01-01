package uk.newbroman.spiewnik

import android.Manifest
import android.content.ComponentName
import android.content.IntentFilter
import android.os.Bundle
import android.os.Looper
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSpeechRecognizer

/** "Five minutes today": the phone's speech service hears the learner, and every way it can fail is answered once. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 30, 35])
class EarTest {
    private val answers = mutableListOf<Pair<Boolean, Any?>>()
    private var ready = 0
    private val activity = Robolectric.buildActivity(MainActivity::class.java).get()
    private val ear = Ear(activity)
    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun listen() { ear.listen("pl-PL", listOf("światło"), { ready++ }) { ok, v -> answers.add(ok to v) }; idle() }
    private fun service() {
        val name = ComponentName("com.example.speech", "Service")
        shadowOf(activity.packageManager).run { addServiceIfNotPresent(name); addIntentFilterForService(name, IntentFilter(RecognitionService.SERVICE_INTERFACE)) }
    }
    private fun allow() = shadowOf(activity.application).grantPermissions(Manifest.permission.RECORD_AUDIO)
    private fun phone() = shadowOf(ShadowSpeechRecognizer.getLatestSpeechRecognizer())
    private fun results(vararg texts: String) = Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(*texts)) }

    @Test fun withoutASpeechServiceThePageIsTold() {
        listen()
        assertEquals(listOf<Pair<Boolean, Any?>>(false to "no_service"), answers)
    }
    @Test fun givesEveryGuessOnce() {
        service(); allow(); listen()
        val p = phone(); p.triggerOnResults(results("światło", "światła")); p.triggerOnError(SpeechRecognizer.ERROR_NO_MATCH); idle()
        assertEquals(listOf<Pair<Boolean, Any?>>(true to listOf("światło", "światła")), answers)
    }
    @Test fun saysWhenToSpeakAndKeepsWhatItHadUnderstood() {
        service(); allow(); listen()
        val p = phone(); val before = ready
        p.triggerOnReadyForSpeech(Bundle()); assertEquals(before + 1, ready)
        p.triggerOnPartialResults(results("zostaw mi")); p.triggerOnError(SpeechRecognizer.ERROR_NO_MATCH); idle()
        assertEquals(listOf<Pair<Boolean, Any?>>(true to listOf("zostaw mi")), answers)
    }
    @Test fun asksInPolishAndToWaitThroughAPause() {
        service(); allow(); listen()
        val ask = phone().lastRecognizerIntent
        assertEquals("pl-PL", ask.getStringExtra(RecognizerIntent.EXTRA_LANGUAGE))
        // read back as an Int: a Long would give -1
        assertEquals(2000, ask.getIntExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, -1))
        assertEquals(2000, ask.getIntExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, -1))
    }
    @Test fun silenceAndALanguageItCannotDo() {
        service(); allow()
        listen(); phone().triggerOnError(SpeechRecognizer.ERROR_NO_MATCH); idle()
        listen(); phone().triggerOnError(SpeechRecognizer.ERROR_CLIENT); idle()
        assertEquals(listOf<Pair<Boolean, Any?>>(false to "silence", false to "no_service"), answers)
    }
    @Test fun asksForTheMicrophoneFirst() {
        service(); listen()
        assertTrue(answers.isEmpty())
        activity.onRequestPermissionsResult(8, arrayOf(Manifest.permission.RECORD_AUDIO), intArrayOf(-1)); idle()
        assertEquals(listOf<Pair<Boolean, Any?>>(false to "denied"), answers)
    }
    @Test fun leavingTheAppClosesTheMicrophone() {
        service(); allow(); listen(); ear.pause(); idle()
        assertEquals(listOf<Pair<Boolean, Any?>>(false to "cancelled"), answers)
    }
}
