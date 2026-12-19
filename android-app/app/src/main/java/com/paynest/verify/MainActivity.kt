package com.paynest.verify

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private lateinit var statusView: TextView
    private lateinit var summaryView: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 48)
        }

        val title = TextView(this).apply {
            text = if (BuildConfig.TRACK == "admin") "PayNest Admin Forwarder" else "PayNest Verify Forwarder"
            textSize = 22f
            setPadding(0, 0, 0, 12)
        }
        val subtitle = TextView(this).apply {
            text = "v${BuildConfig.VERSION_NAME} • Whitelist-only SMS sync • HTTPS + HMAC-SHA256"
            textSize = 12f
            setPadding(0, 0, 0, 32)
        }

        val urlInput = EditText(this).apply {
            hint = "Server URL"
            setText(ApiClient.serverUrl(this@MainActivity))
            inputType = InputType.TYPE_TEXT_VARIATION_URI
        }
        val keyInput = EditText(this).apply {
            hint = if (BuildConfig.TRACK == "admin") "Admin Device Key (adv_...)" else "Device Key (dv_...)"
            setText(ApiClient.deviceKey(this@MainActivity))
        }

        statusView = TextView(this).apply {
            textSize = 14f
            setPadding(0, 24, 0, 16)
        }
        summaryView = TextView(this).apply {
            textSize = 13f
            setPadding(0, 8, 0, 24)
        }

        val pairBtn = Button(this).apply {
            text = "Pair Device"
            setOnClickListener {
                statusView.text = "Pairing..."
                thread {
                    val (ok, msg) = ApiClient.register(this@MainActivity, urlInput.text.toString(), keyInput.text.toString())
                    runOnUiThread {
                        statusView.text = msg
                        if (ok) {
                            SyncJobService.schedulePeriodic(this@MainActivity)
                            SyncJobService.scheduleImmediate(this@MainActivity)
                            refreshStatus()
                        }
                    }
                }
            }
        }

        val syncBtn = Button(this).apply {
            text = "Sync Now & Heartbeat"
            setOnClickListener {
                SyncJobService.scheduleImmediate(this@MainActivity)
                refreshStatus()
            }
        }

        val batteryBtn = Button(this).apply {
            text = "Battery & Autostart Help"
            setOnClickListener {
                try {
                    startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                } catch (_: Exception) {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
                }
            }
        }

        val wipeBtn = Button(this).apply {
            text = "Stop and Delete Data"
            setOnClickListener {
                SyncJobService.cancelAll(this@MainActivity)
                ApiClient.wipeAll(this@MainActivity)
                keyInput.setText("")
                statusView.text = "Stopped and all local data wiped."
                summaryView.text = ""
            }
        }

        root.addView(title)
        root.addView(subtitle)
        root.addView(urlInput)
        root.addView(keyInput)
        root.addView(pairBtn)
        root.addView(syncBtn)
        root.addView(batteryBtn)
        root.addView(wipeBtn)
        root.addView(statusView)
        root.addView(summaryView)

        setContentView(ScrollView(this).apply { addView(root) })
        requestSmsPermissionIfNeeded()
        refreshStatus()
    }

    private fun requestSmsPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (checkSelfPermission(Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(Manifest.permission.RECEIVE_SMS), 101)
            }
        }
    }

    private fun refreshStatus() {
        val db = QueueDb(this)
        val paired = ApiClient.isPaired(this)
        statusView.text = if (paired) {
            "Paired • Pending SMS queue: ${db.count()} • Senders: ${ApiClient.whitelist(this).size}"
        } else {
            "Not paired. Paste your device key from PayNest dashboard."
        }
        if (paired && BuildConfig.TRACK == "admin") {
            thread {
                val summary = ApiClient.fetchAdminSummary(this)
                if (summary != null) {
                    runOnUiThread { summaryView.text = "Platform Summary:\n$summary" }
                }
            }
        }
    }
}
