package com.paynest.verify

import android.content.Context
import android.content.SharedPreferences

class Config(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("paynest_verify", Context.MODE_PRIVATE)

    var consentAccepted: Boolean
        get() = prefs.getBoolean("consent", false)
        set(v) = prefs.edit().putBoolean("consent", v).apply()

    var enabled: Boolean
        get() = prefs.getBoolean("enabled", false)
        set(v) = prefs.edit().putBoolean("enabled", v).apply()

    var deviceKey: String
        get() = prefs.getString("device_key", "") ?: ""
        set(v) = prefs.edit().putString("device_key", v.trim()).apply()

    var deviceSecret: String
        get() = prefs.getString("device_secret", "") ?: ""
        set(v) = prefs.edit().putString("device_secret", v.trim()).apply()

    var serverUrl: String
        get() = prefs.getString("server_url", BuildConfig.DEFAULT_SERVER_URL)
            ?: BuildConfig.DEFAULT_SERVER_URL
        set(v) = prefs.edit().putString("server_url", v.trim().trimEnd('/')).apply()

    var lastUploadAt: Long
        get() = prefs.getLong("last_upload_at", 0L)
        set(v) = prefs.edit().putLong("last_upload_at", v).apply()

    var sentCount: Int
        get() = prefs.getInt("sent_count", 0)
        set(v) = prefs.edit().putInt("sent_count", v).apply()

    var failedCount: Int
        get() = prefs.getInt("failed_count", 0)
        set(v) = prefs.edit().putInt("failed_count", v).apply()

    var minAppVersion: String
        get() = prefs.getString("min_app_version", "1.0.0") ?: "1.0.0"
        set(v) = prefs.edit().putString("min_app_version", v).apply()

    var whitelistCsv: String
        get() = prefs.getString("whitelist", "bKash,NAGAD,16216,Upay") ?: "bKash,NAGAD,16216,Upay"
        set(v) = prefs.edit().putString("whitelist", v).apply()

    fun isSenderAllowed(sender: String): Boolean {
        val clean = sender.trim().lowercase()
        return whitelistCsv.split(",")
            .map { it.trim().lowercase() }
            .any { it.isNotEmpty() && it == clean }
    }

    fun clearAll() {
        prefs.edit().clear().apply()
    }
}
