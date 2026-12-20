package com.paynest.verify

import android.os.Build
import org.json.JSONObject
import java.net.URL
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import javax.net.ssl.HttpsURLConnection

object ApiClient {

    private fun hmacSha256(message: String, secret: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        return mac.doFinal(message.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    private fun signedRequest(
        method: String,
        urlStr: String,
        deviceKey: String,
        deviceSecret: String,
        jsonBody: String = "",
    ): Pair<Int, String> {
        val conn = (URL(urlStr).openConnection() as HttpsURLConnection).apply {
            requestMethod = method
            connectTimeout = 10000
            readTimeout = 10000
            val ts = (System.currentTimeMillis() / 1000L).toString()
            val nonce = UUID.randomUUID().toString()
            val secret = deviceSecret.ifEmpty { deviceKey }
            val sig = hmacSha256(jsonBody + ts, secret)

            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("X-Device-Key", deviceKey)
            setRequestProperty("X-Timestamp", ts)
            setRequestProperty("X-Nonce", nonce)
            setRequestProperty("X-Signature", sig)
            if (method == "POST") {
                doOutput = true
            }
        }
        return try {
            if (method == "POST") {
                conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            Pair(code, text)
        } finally {
            conn.disconnect()
        }
    }

    fun fetchConfig(cfg: Config): Boolean {
        val (code, body) = signedRequest("GET", "${cfg.serverUrl}/device/config", cfg.deviceKey, cfg.deviceSecret)
        if (code !in 200..299) return false
        val json = JSONObject(body)
        val arr = json.optJSONArray("sender_whitelist")
        if (arr != null && arr.length() > 0) {
            val list = (0 until arr.length()).mapNotNull { arr.optString(it) }
            cfg.whitelistCsv = list.joinToString(",")
        }
        val rel = json.optJSONObject("release")
        if (rel != null) {
            cfg.minAppVersion = rel.optString("min_version", "1.0.0")
        }
        return true
    }

    fun sendHeartbeat(cfg: Config, batteryPct: Int): Boolean {
        val payload = JSONObject().apply {
            put("battery_pct", batteryPct)
            put("android_version", "Android ${Build.VERSION.RELEASE}")
            put("app_version", BuildConfig.VERSION_NAME)
        }.toString()
        val (code, _) = signedRequest("POST", "${cfg.serverUrl}/device/heartbeat", cfg.deviceKey, cfg.deviceSecret, payload)
        return code in 200..299
    }

    fun uploadSms(cfg: Config, sms: QueuedSms): Boolean {
        val payload = JSONObject().apply {
            put("sender", sms.sender)
            put("body", sms.body)
            put("received_at", sms.receivedAt)
            put("sim_slot", sms.simSlot)
            put("sms_hash", sms.smsHash)
        }.toString()
        val (code, _) = signedRequest("POST", "${cfg.serverUrl}/device/sms", cfg.deviceKey, cfg.deviceSecret, payload)
        return code in 200..299
    }
}
