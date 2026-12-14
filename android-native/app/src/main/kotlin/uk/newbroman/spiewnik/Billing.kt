package uk.newbroman.spiewnik

import android.app.Activity
import android.os.Handler
import android.os.Looper
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONArray
import org.json.JSONObject

/*
 * The supporter purchase (Martin, 13 Dec 2026: £1.99, once per person, enforced by Play) by the Play Billing Library. The same three
 * calls the page made to Chrome's Digital Goods API (src/lib/billing.js): product details, owned purchases, buy.
 *
 * The app does NOT acknowledge or consume: the page sends each purchase token to /api/supporter, which checks it with Google and
 * acknowledges it (one place for that, as with the wrapper); loadSupporter() re-sends listed tokens, so a purchase confirmed late is
 * still acknowledged within Play's three days. Never consumed, so Play refuses a second purchase and keeps listing this one.
 * Connection handling as in Music of the Spheres' Billing.kt: calls wait for one connection; a failed one is tried again once.
 */
class Billing(private val a: Activity) {
    private var pendingBuy: ((Boolean, Any?) -> Unit)? = null
    private val client: BillingClient = BillingClient.newBuilder(a)
        .setListener { r, ps -> bought(r, ps) }
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .build()
    private val details = HashMap<String, ProductDetails>()

    private val waiting = ArrayList<Pair<() -> Unit, (String) -> Unit>>(); private var connecting = false; private var retried = false
    private fun ready(then: () -> Unit, fail: (String) -> Unit) {
        a.runOnUiThread {
            if (client.isReady) { then(); return@runOnUiThread }
            waiting.add(then to fail); if (connecting) return@runOnUiThread; connecting = true
            client.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(r: BillingResult) { a.runOnUiThread {
                    val ok = r.responseCode == BillingClient.BillingResponseCode.OK
                    connecting = false
                    val w = ArrayList(waiting); waiting.clear()
                    if (!ok && !retried) { retried = true; Handler(Looper.getMainLooper()).postDelayed({ w.forEach { ready(it.first, it.second) } }, 1000); return@runOnUiThread }
                    if (ok) retried = false
                    w.forEach { if (ok) it.first() else it.second("setup ${r.responseCode} ${r.debugMessage}".trim()) }
                } }
                override fun onBillingServiceDisconnected() { a.runOnUiThread { connecting = false } }
            })
        }
    }

    private fun query(ids: List<String>, then: (BillingResult, List<ProductDetails>) -> Unit) {
        val q = QueryProductDetailsParams.newBuilder().setProductList(ids.map {
            QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.INAPP).build()
        }).build()
        client.queryProductDetailsAsync(q) { r, res -> then(r, res.productDetailsList) }
    }

    fun details(ids: List<String>, done: (Boolean, Any?) -> Unit) = ready({
        if (ids.isEmpty()) { done(true, JSONArray()); return@ready }
        query(ids) { r, list ->
            if (r.responseCode != BillingClient.BillingResponseCode.OK) { done(false, "details ${r.responseCode}"); return@query }
            val out = JSONArray()
            for (d in list) {
                details[d.productId] = d
                val o = d.oneTimePurchaseOfferDetails ?: continue
                out.put(JSONObject().put("itemId", d.productId).put("title", d.name).put("description", d.description)
                    .put("price", JSONObject().put("currency", o.priceCurrencyCode).put("value", (o.priceAmountMicros / 1e6).toString())))
            }
            done(true, out)
        }
    }, { done(false, it) })

    fun purchases(done: (Boolean, Any?) -> Unit) = ready({
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { r, ps ->
            if (r.responseCode != BillingClient.BillingResponseCode.OK) { done(false, "purchases ${r.responseCode}"); return@queryPurchasesAsync }
            val out = JSONArray()
            for (p in ps) if (p.purchaseState == Purchase.PurchaseState.PURCHASED) for (s in p.products) out.put(JSONObject().put("itemId", s).put("purchaseToken", p.purchaseToken))
            done(true, out)
        }
    }, { done(false, it) })

    fun buy(sku: String, done: (Boolean, Any?) -> Unit) = ready({
        val go = { d: ProductDetails ->
            pendingBuy = done
            val r = client.launchBillingFlow(a, BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(
                BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build())).build())
            if (r.responseCode != BillingClient.BillingResponseCode.OK) { pendingBuy = null; done(false, "launch ${r.responseCode}") }
        }
        val d = details[sku]
        if (d != null) go(d) else query(listOf(sku)) { r, list ->
            val x = list.firstOrNull()
            if (r.responseCode != BillingClient.BillingResponseCode.OK || x == null) done(false, "NotSupportedError")
            else { details[sku] = x; a.runOnUiThread { go(x) } }
        }
    }, { done(false, it) })

    private fun bought(r: BillingResult, ps: List<Purchase>?) {
        val done = pendingBuy ?: return; pendingBuy = null
        when (r.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                val p = ps?.firstOrNull()
                when {
                    p == null -> done(false, "AbortError")
                    p.purchaseState == Purchase.PurchaseState.PENDING -> done(true, JSONObject().put("pending", true))
                    else -> done(true, JSONObject().put("purchaseToken", p.purchaseToken))
                }
            }
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> done(true, JSONObject())
            BillingClient.BillingResponseCode.USER_CANCELED -> done(false, "AbortError")
            else -> done(false, "buy ${r.responseCode}")
        }
    }

    fun destroy() { try { client.endConnection() } catch (_: Exception) {} }
}
