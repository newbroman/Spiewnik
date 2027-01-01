package uk.newbroman.spiewnik

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/*
 * Reading a line aloud (Practice → Listen). A WebView has no speechSynthesis, unlike Chrome, so the page asks the app, and the app uses
 * the phone's own text-to-speech voice. The engine starts on the first Listen.
 *
 * speak() answers once: true when the voice starts (or a newer line replaced this one before it could), else "no_engine" (the phone has
 * no working text-to-speech), "no_voice" (no voice for this language) or "speech_failed". Everything here runs on the main thread.
 */
class Speech(private val a: Activity) {
    private class Line(val text: String, val lang: String, val rate: Float, val done: (Boolean, Any?) -> Unit)

    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ready = false
    private var next: Line? = null                       // waits for the engine to start
    private val started = HashMap<String, (Boolean, Any?) -> Unit>()
    private var count = 0
    private var away = false                             // the app is not in front: nothing is spoken

    fun speak(text: String, lang: String, rate: Double, done: (Boolean, Any?) -> Unit) {
        val line = Line(text.take(TextToSpeech.getMaxSpeechInputLength() - 1), lang, rate.toFloat().coerceIn(0.2f, 2f), done)
        if (away || line.text.isBlank()) { done(true, null); return }
        if (ready) { say(line); return }
        next?.done?.invoke(true, null)
        next = line
        // The answer can come before the constructor returns (no engine at all), so handle it in a later turn
        if (tts == null) tts = TextToSpeech(a.applicationContext) { status -> main.post { onReady(status) } }
    }

    private fun onReady(status: Int) {
        val engine = tts ?: return
        val line = next; next = null
        if (status != TextToSpeech.SUCCESS) {
            engine.shutdown(); tts = null                 // the next Listen tries again
            line?.done?.invoke(false, "no_engine"); return
        }
        ready = true
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String) = answer(id, true, null)
            override fun onDone(id: String) = answer(id, true, null)
            override fun onStop(id: String, interrupted: Boolean) = answer(id, true, null)
            @Deprecated("Android 5 and older") override fun onError(id: String) = answer(id, false, "speech_failed")
            override fun onError(id: String, code: Int) =
                answer(id, false, if (code == TextToSpeech.ERROR_NOT_INSTALLED_YET) "no_voice" else "speech_failed")
        })
        if (line != null) say(line)
    }

    private fun say(line: Line) {
        val engine = tts ?: return line.done(false, "no_engine")
        if (engine.setLanguage(Locale.forLanguageTag(line.lang)) < TextToSpeech.LANG_AVAILABLE) { line.done(false, "no_voice"); return }
        engine.setSpeechRate(line.rate)
        val id = "line" + (++count)
        started[id] = line.done
        if (engine.speak(line.text, TextToSpeech.QUEUE_FLUSH, Bundle(), id) != TextToSpeech.SUCCESS) {
            // The engine has gone away (updated or switched off): start a new one next time
            started.remove(id); engine.shutdown(); tts = null; ready = false
            line.done(false, "speech_failed")
        }
    }

    private fun answer(id: String, ok: Boolean, err: Any?) { main.post { started.remove(id)?.invoke(ok, err) } }

    fun pause() { away = true; stop() }
    fun resume() { away = false }
    fun stop() { next?.done?.invoke(true, null); next = null; if (ready) tts?.stop() }
    fun destroy() { next = null; started.clear(); tts?.shutdown(); tts = null; ready = false }
}
