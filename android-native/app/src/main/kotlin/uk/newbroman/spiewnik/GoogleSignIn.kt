package uk.newbroman.spiewnik

import android.app.Activity
import android.os.CancellationSignal
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import org.json.JSONObject

/*
 * Sign in with Google inside the app (Google refuses its sign-in page inside a WebView). Google's own account sheet, by Android's
 * Credential Manager; the ID token goes back to the page, which signs in to Supabase with it (src/lib/nativeAuth.js,
 * signInWithIdToken). The server client ID is the "Web" OAuth client that Supabase's Google provider already uses; the token's
 * audience is that client, so Supabase accepts it once that client ID (and this app's Android client) are listed there.
 *
 * The page sends the SHA-256 of a nonce it keeps; Google puts it in the token and Supabase checks it against the raw nonce.
 * Errors: "cancelled" (the page stops quietly), "no_credential" (no Google account: the page uses a browser tab), anything else
 * as "code|detail", which the page shows (Martin, 14 Dec 2026: show an error, don't do nothing).
 */
class GoogleSignIn(private val a: Activity) {
    private val cm = CredentialManager.create(a)
    private val mainThread = java.util.concurrent.Executor { android.os.Handler(android.os.Looper.getMainLooper()).post(it) }

    fun signIn(nonceHash: String, done: (Boolean, Any?) -> Unit) {
        val clientId = BuildConfig.GOOGLE_WEB_CLIENT_ID
        if (clientId.isBlank()) { done(false, "unavailable"); return }
        val option = GetSignInWithGoogleOption.Builder(clientId).setNonce(nonceHash).build()
        val req = GetCredentialRequest.Builder().addCredentialOption(option).build()
        a.runOnUiThread {
            // Not a.mainExecutor: that needs Android 9, and the app runs from Android 7
            cm.getCredentialAsync(a, req, CancellationSignal(), mainThread,
                object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                    override fun onResult(result: GetCredentialResponse) {
                        val c = result.credential
                        if (c is CustomCredential && c.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                            try { done(true, JSONObject().put("idToken", GoogleIdTokenCredential.createFrom(c.data).idToken)) }
                            catch (e: Exception) { done(false, "bad_credential|${e.javaClass.simpleName}") }
                        } else done(false, "bad_credential|${c.type}")
                    }
                    override fun onError(e: GetCredentialException) {
                        // "code|detail": the page shows the detail (e.g. a sign-in client missing for this signing key)
                        done(false, when (e) {
                            is GetCredentialCancellationException -> "cancelled"
                            is NoCredentialException -> "no_credential"
                            else -> "unavailable|${e.type}: ${e.message ?: ""}".trimEnd(' ', ':')
                        })
                    }
                })
        }
    }
}
