package com.paynest.verify

import android.content.Context
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

object ApiClient {
    private const val PREFS = "paynest_prefs"
    private val rng = SecureRandom()

    fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun serverUrl(ctx: Context): String =
        (prefs(ctx).getString("server_url", BuildConfig.DEFAULT_SERVER_URL) ?: BuildConfig.DEFAULT_SERVER_URL)
            .trimEnd('/')

    fun deviceKey(ctx: Context): String = prefs(ctx).getString("device_key", "") ?: ""
    fun deviceSecret(ctx: Context): String = prefs(ctx).getString("device_secret", "") ?: ""
    fun isPaired(ctx: Context): Boolean = deviceKey(ctx).isNotEmpty() && deviceSecret(ctx).isNotEmpty()

    fun whitelist(ctx: Context): Set<String> {
        val raw = prefs(ctx).getString("whitelist", "bKash,16247,NAGAD,16167,16216,ROCKET,Upay,16268,BINANCE") ?: ""
        return raw.split(",").map { it.trim().uppercase() }.filter { it.isNotEmpty() }.toSet()
    }

    fun register(ctx: Context, baseUrl: String, key: String): Pair<Boolean, String> {
        val cleanBase = baseUrl.trimEnd('/')
        val body = JSONObject().apply {
            put("device_key", key.trim())
            put("android_version", Build.VERSION.RELEASE)
            put("app_version", BuildConfig.VERSION_NAME)
        }.toString()
        val url = "$cleanBase${BuildConfig.API_PREFIX}/register"
        val (code, resp) = rawPost(url, body, mapOf("X-Device-Key" to key.trim()))
        if (code in 200..299) {
            return try {
                val json = JSONObject(resp)
                val secret = json.getString("device_secret")
                prefs(ctx).edit()
                    .putString("server_url", cleanBase)
                    .putString("device_key", key.trim())
                    .putString("device_secret", secret)
                    .putString("device_name", json.optString("name", "Device"))
                    .apply()
                true to "Paired as ${json.optString("name", "Device")}"
            } catch (e: Exception) {
                false to "Invalid server response"
            }
        }
        return false to "Pairing failed (HTTP $code)"
    }

    fun syncConfig(ctx: Context): Boolean {
        if (!isPaired(ctx)) return false
        val path = "${BuildConfig.API_PREFIX}/config"
        val (code, resp) = signedRequest(ctx, "GET", path, "")
        if (code !in 200..299) return false
        return try {
            val json = JSONObject(resp)
            val arr = json.optJSONArray("sender_whitelist") ?: JSONArray()
            val list = (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
            if (list.isNotEmpty()) {
                prefs(ctx).edit().putString("whitelist", list.joinToString(",")).apply()
            }
            val rel = json.optJSONObject("latest_release")
            if (rel != null) {
                prefs(ctx).edit().putInt("latest_version_code", rel.optInt("version_code", 1)).apply()
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    fun sendHeartbeat(ctx: Context, batteryPct: Int, queueSize: Int): Boolean {
        if (!isPaired(ctx)) return false
        val body = JSONObject().apply {
            put("battery_pct", batteryPct)
            put("queue_size", queueSize)
            put("android_version", Build.VERSION.RELEASE)
            put("app_version", BuildConfig.VERSION_NAME)
        }.toString()
        val (code, _) = signedRequest(ctx, "POST", "${BuildConfig.API_PREFIX}/heartbeat", body)
        return code in 200..299
    }

    fun uploadSmsBatch(ctx: Context, items: List<QueuedSms>): Boolean {
        if (!isPaired(ctx) || items.isEmpty()) return false
        val arr = JSONArray()
        for (item in items) {
            arr.put(JSONObject().apply {
                put("sender", item.sender)
                put("body", item.body)
                put("sim_slot", item.simSlot)
                put("received_at", item.receivedAtSec)
                put("sms_hash", item.smsHash)
            })
        }
        val body = JSONObject().put("messages", arr).toString()
        val (code, _) = signedRequest(ctx, "POST", "${BuildConfig.API_PREFIX}/sms", body)
        return code in 200..299
    }

    fun fetchAdminSummary(ctx: Context): String? {
        if (!isPaired(ctx) || BuildConfig.TRACK != "admin") return null
        val (code, resp) = signedRequest(ctx, "GET", "${BuildConfig.API_PREFIX}/summary", "")
        return if (code in 200..299) resp else null
    }

    fun wipeAll(ctx: Context) {
        prefs(ctx).edit().clear().apply()
        QueueDb(ctx).clearAll()
    }

    /** Exact canonical HMAC-SHA256 matching PHP DeviceSignedMiddleware: METHOD\nPATH\nTIMESTAMP\nNONCE\nBODY */
    fun signCanonical(method: String, path: String, timestamp: String, nonce: String, body: String, secret: String): String {
        val canonical = "${method.uppercase()}\n$path\n$timestamp\n$nonce\n$body"
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return mac.doFinal(canonical.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    private fun signedRequest(ctx: Context, method: String, subPath: String, body: String): Pair<Int, String> {
        val fullUrl = serverUrl(ctx) + subPath
        val uriPath = Uri.parse(fullUrl).path ?: subPath
        val timestamp = (System.currentTimeMillis() / 1000L).toString()
        val nonceBytes = ByteArray(12)
        rng.nextBytes(nonceBytes)
        val nonce = nonceBytes.joinToString("") { "%02x".format(it) }
        val sig = signCanonical(method, uriPath, timestamp, nonce, body, deviceSecret(ctx))

        val headers = mapOf(
            "X-Device-Key" to deviceKey(ctx),
            "X-Timestamp" to timestamp,
            "X-Nonce" to nonce,
            "X-Signature" to sig,
        )
        return if (method == "GET") rawGet(fullUrl, headers) else rawPost(fullUrl, body, headers)
    }

    private fun rawPost(urlStr: String, body: String, headers: Map<String, String>): Pair<Int, String> {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection)
        return try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 10000
            conn.readTimeout = 15000
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
            code to text
        } catch (e: Exception) {
            0 to (e.message ?: "Network error")
        } finally {
            conn.disconnect()
        }
    }

    private fun rawGet(urlStr: String, headers: Map<String, String>): Pair<Int, String> {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection)
        return try {
            conn.requestMethod = "GET"
            conn.connectTimeout = 10000
            conn.readTimeout = 15000
            headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""
            code to text
        } catch (e: Exception) {
            0 to (e.message ?: "Network error")
        } finally {
            conn.disconnect()
        }
    }
}
