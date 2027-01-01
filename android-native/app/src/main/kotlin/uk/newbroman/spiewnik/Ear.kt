package uk.newbroman.spiewnik

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/*
 * Hearing the learner in "Five minutes today" (src/lib/listen.js), from 2.0.5. The phone's own speech service listens inside the app:
 * Google's speech window never opens (Martin, 30 Dec 2026). MainActivity asks for the microphone at the first use.
 *
 * The learner is told to speak only once the service is ready (`ready`): on a slow phone that takes a second, and words said before are lost.
 * The service is given the right answers to listen out for (Android 13 and later) and asked to wait through a learner's pauses.
 *
 * listen() answers once: a list of what may have been said, best first, else "denied" (no microphone permission), "silence", "network",
 * "cancelled", or "no_service" (no speech service, or not for this language): the page then records the answer itself.
 * Everything here runs on the main thread.
 */
class Ear(private val a: MainActivity) {
    private val main = Handler(Looper.getMainLooper())
    private var ear: SpeechRecognizer? = null
    private var answer: ((Boolean, Any?) -> Unit)? = null
    private var finished = false
    private var partial: List<String> = emptyList()
    /** A speech service that never answers must not leave the button listening for ever. */
    private val noReply = Runnable { end(false, "no_service") }

    fun listen(lang: String, expect: List<String>, ready: () -> Unit, done: (Boolean, Any?) -> Unit) {
        cancel()
        if (!SpeechRecognizer.isRecognitionAvailable(a)) { done(false, "no_service"); return }
        answer = done
        // By the time the learner has answered the permission question, this may have been cancelled
        a.withMicrophone { granted -> if (answer === done) { if (granted) start(lang, expect, ready) else end(false, "denied") } }
    }

    private fun start(lang: String, expect: List<String>, ready: () -> Unit) {
        finished = false; partial = emptyList()
        val e = try { SpeechRecognizer.createSpeechRecognizer(a) } catch (_: Exception) { end(false, "no_service"); return }
        ear = e
        e.setRecognitionListener(object : RecognitionListener {
            override fun onResults(results: Bundle?) {
                if (ear !== e) return
                val texts = (texts(results) + partial).distinct()
                if (texts.isEmpty()) end(false, "silence") else end(true, texts)
            }
            override fun onError(error: Int) {
                if (ear !== e) return
                if (partial.isNotEmpty()) { end(true, partial); return } // it had understood something before it gave up
                end(false, when (error) {
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "silence"
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "network"
                    else -> if (finished) "silence" else "no_service"
                })
            }
            override fun onReadyForSpeech(params: Bundle?) { if (ear === e) { main.removeCallbacks(noReply); ready() } }
            override fun onEndOfSpeech() { if (ear === e) main.postDelayed(noReply, WAIT) }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onPartialResults(partialResults: Bundle?) { if (ear === e) texts(partialResults).let { if (it.isNotEmpty()) partial = it } }
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
        val ask = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, PAUSE)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, PAUSE)
        if (Build.VERSION.SDK_INT >= 33 && expect.isNotEmpty()) ask.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(expect))
        main.postDelayed(noReply, WAIT)
        try { e.startListening(ask) } catch (_: Exception) { end(false, "no_service") }
    }

    private fun texts(b: Bundle?): List<String> = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() }

    /** The learner has finished: the service works out what it has heard so far. */
    fun finish() { finished = true; try { ear?.stopListening() } catch (_: Exception) { end(false, "silence") } }
    fun cancel() { if (answer != null) end(false, "cancelled") }
    /** Leaving the app closes the microphone. The permission question also pauses the app, before there is anything to close. */
    fun pause() { if (ear != null) cancel() }

    private fun end(ok: Boolean, v: Any?) {
        main.removeCallbacks(noReply)
        val e = ear; ear = null
        val done = answer; answer = null
        try { e?.cancel(); e?.destroy() } catch (_: Exception) { /* the service has already gone */ }
        done?.invoke(ok, v)
    }

    private companion object { const val WAIT = 8000L
        /** An Int, not a Long: Google's service ignores a Long here and uses 0 (seen in the Ulefone's log, 1 Jan 2027). */
        const val PAUSE = 2000
    }
}
