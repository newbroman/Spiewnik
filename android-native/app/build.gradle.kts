// Śpiewnik's Android app (task 23, option 2; Martin 14 Dec 2026): a Kotlin app with its own WebView showing the live site, on the
// Music of the Spheres pattern. Same package and upload key as the Bubblewrap wrapper (android/), so it installs as an update over 1.3.x.
// Build: android-native/build.sh (an unsigned bundle for Martin to sign).
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "uk.newbroman.spiewnik"
    compileSdk = 36
    defaultConfig {
        applicationId = "uk.newbroman.spiewnik"
        minSdk = 24; targetSdk = 36   // Android 7, as the wrapper (Martin, 14 Dec: keep 1.3.0's devices). Play Billing needs 23
        // Raise both for every Play upload. The wrapper was 1.3.0 = code 2.
        versionCode = (project.findProperty("vc")?.toString() ?: "10").toInt()
        versionName = project.findProperty("vn")?.toString() ?: "2.0.7"
        buildConfigField("String", "SITE", "\"spiewnik-72w.pages.dev\"")
        buildConfigField("String", "GOOGLE_WEB_CLIENT_ID", "\"${project.findProperty("spiewnikGoogleWebClientId") ?: ""}\"")
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        // Release is left unsigned: Martin signs the bundle with the upload key.
        getByName("release") { isMinifyEnabled = false; signingConfig = null }
    }
    testOptions { unitTests.isIncludeAndroidResources = true
        // Robolectric fetches Android itself; Maven Central rate-limits this network, so use the same mirror as the build
        unitTests.all { it.forkEvery = 1; it.systemProperty("robolectric.dependency.repo.url", "https://maven-central.storage-download.googleapis.com/maven2/") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }
dependencies {
    implementation("com.android.billingclient:billing:8.3.0")          // the supporter purchase
    implementation("androidx.credentials:credentials:1.5.0")             // Sign in with Google (Credential Manager)
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("androidx.browser:browser:1.8.0")                     // Custom Tabs for other sites and the sign-in fallback
    implementation("androidx.core:core:1.15.0")                          // window insets (SafeArea.kt), edge to edge on every version
    implementation("androidx.webkit:webkit:1.12.1")
    testImplementation("junit:junit:4.13.2")                             // SafeAreaTest: insets on Android 7 to 16 (Robolectric)
    testImplementation("org.robolectric:robolectric:4.16")                      // the page bridge, for the site's own origin only
}
