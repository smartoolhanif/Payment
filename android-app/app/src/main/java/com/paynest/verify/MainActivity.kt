package com.paynest.verify

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Pure framework Activity with programmatic Views and zero third-party libraries
 * to keep the release APK compact (<= 500 KB).
 */
class MainActivity : Activity() {

    private lateinit var cfg: Config
    private lateinit var db: QueueDb
    private lateinit var rootContainer: LinearLayout
    private val executor = Executors.newSingleThreadExecutor()
    private var editingSetup = false
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    private val colorBg = Color.parseColor("#F6F7FB")
    private val colorCard = Color.parseColor("#FFFFFF")
    private val colorPrimary = Color.parseColor("#4F46E5")
    private val colorPrimarySoft = Color.parseColor("#EEF2FF")
    private val colorText = Color.parseColor("#0F172A")
    private val colorMuted = Color.parseColor("#64748B")
    private val colorBorder = Color.parseColor("#E2E8F0")
    private val colorSuccess = Color.parseColor("#059669")
    private val colorSuccessSoft = Color.parseColor("#ECFDF5")
    private val colorWarning = Color.parseColor("#B45309")
    private val colorWarningSoft = Color.parseColor("#FFFBEB")
    private val colorDanger = Color.parseColor("#DC2626")
    private val colorDangerSoft = Color.parseColor("#FEF2F2")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        cfg = Config(this)
        db = QueueDb(this)

        val scroll = ScrollView(this).apply {
            setBackgroundColor(colorBg)
            isFillViewport = true
        }
        rootContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = dp(18)
            setPadding(pad, dp(24), pad, dp(32))
        }
        scroll.addView(
            rootContainer,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ),
        )
        setContentView(scroll)

        if (cfg.enabled && cfg.deviceKey.isNotEmpty()) {
            SyncJobService.schedulePeriodic(this)
        }
        renderScreen()
    }

    override fun onStart() {
        super.onStart()
        registerNetworkFlushCallback()
        if (cfg.consentAccepted && cfg.deviceKey.isNotEmpty() && !editingSetup) {
            renderStatusView()
        }
    }

    override fun onStop() {
        super.onStop()
        unregisterNetworkFlushCallback()
    }

    override fun onDestroy() {
        super.onDestroy()
        executor.shutdownNow()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray,
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_SMS_PERMISSION) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            if (granted) {
                toast("SMS permission granted.")
                if (cfg.deviceKey.isNotEmpty()) {
                    cfg.enabled = true
                    SyncJobService.schedulePeriodic(this)
                    SyncJobService.scheduleNow(this)
                }
            } else {
                toast("SMS permission denied. Forwarding cannot run until allowed.")
            }
            renderScreen()
        }
    }

    private fun renderScreen() {
        when {
            !cfg.consentAccepted -> renderConsentView()
            cfg.deviceKey.isEmpty() || editingSetup -> renderSetupView()
            else -> renderStatusView()
        }
    }

    // -------------------------------------------------------------------------
    // 1. First-run Privacy Consent Screen
    // -------------------------------------------------------------------------
    private fun renderConsentView() {
        rootContainer.removeAllViews()
        rootContainer.addView(buildHeader("Privacy & SMS Access"))

        val card = makeCard()
        card.addView(
            makeTitle("How PayNest Verify protects your privacy"),
        )
        card.addView(spacer(10))
        card.addView(
            makeBody(
                "This app only reads incoming payment confirmation SMS from whitelisted mobile " +
                    "financial service senders:",
            ),
        )
        card.addView(spacer(8))
        val sendersBox = makePillBox(
            cfg.whitelistCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }.joinToString("  •  "),
            colorPrimarySoft,
            colorPrimary,
        )
        card.addView(sendersBox)
        card.addView(spacer(12))
        card.addView(
            makeBody(
                "• Personal chats, OTP codes, and bank messages NOT on the whitelist are ignored " +
                    "locally on your phone and never leave the device.\n\n" +
                    "• Matched payment SMS are sent over HTTPS with HMAC-SHA256 signatures to your " +
                    "configured PayNest server.\n\n" +
                    "• You can turn forwarding OFF or wipe all local data at any time.",
            ),
        )
        card.addView(spacer(16))

        val privacyBtn = makeSecondaryButton("Read Privacy Policy") {
            openExternalUrl(BuildConfig.PRIVACY_URL)
        }
        card.addView(privacyBtn)
        card.addView(spacer(10))

        val acceptBtn = makePrimaryButton("Accept & Continue") {
            cfg.consentAccepted = true
            editingSetup = true
            renderScreen()
        }
        card.addView(acceptBtn)
        card.addView(spacer(8))

        val declineBtn = makeGhostButton("Decline & Exit") {
            finish()
        }
        card.addView(declineBtn)

        rootContainer.addView(card)
        rootContainer.addView(spacer(12))
        rootContainer.addView(makeFooterNote("App v${BuildConfig.VERSION_NAME} • Zero third-party trackers"))
    }

    // -------------------------------------------------------------------------
    // 2. Setup Screen
    // -------------------------------------------------------------------------
    private fun renderSetupView() {
        rootContainer.removeAllViews()
        rootContainer.addView(buildHeader("Connect Device"))

        val card = makeCard()
        card.addView(makeTitle("Device Credentials"))
        card.addView(spacer(4))
        card.addView(
            makeBody("Copy your Device Key from PayNest Dashboard → Devices."),
        )
        card.addView(spacer(14))

        card.addView(makeLabel("Server URL (HTTPS required)"))
        val urlInput = makeInput(
            hint = "https://api.yourdomain.com/api/v1",
            value = cfg.serverUrl,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI,
        )
        card.addView(urlInput)
        card.addView(spacer(12))

        card.addView(makeLabel("Device Key"))
        val keyInput = makeInput(
            hint = "dev_live_...",
            value = cfg.deviceKey,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS,
        )
        card.addView(keyInput)
        card.addView(spacer(12))

        card.addView(makeLabel("Device Secret (optional if different from key)"))
        val secretInput = makeInput(
            hint = "Leave blank to sign with Device Key",
            value = cfg.deviceSecret,
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD,
        )
        card.addView(secretInput)
        card.addView(spacer(14))

        if (!hasSmsPermission()) {
            val permNotice = makePillBox(
                "SMS permission required: Android will ask you to allow reading incoming payment SMS.",
                colorWarningSoft,
                colorWarning,
            )
            card.addView(permNotice)
            card.addView(spacer(12))
        }

        val statusMsg = TextView(this).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setTextColor(colorMuted)
            visibility = View.GONE
        }

        val activateBtn = makePrimaryButton("Active") {
            val serverUrl = urlInput.text.toString().trim().trimEnd('/')
            val deviceKey = keyInput.text.toString().trim()
            val deviceSecret = secretInput.text.toString().trim()

            if (!serverUrl.startsWith("https://")) {
                statusMsg.text = "Server URL must start with https://"
                statusMsg.setTextColor(colorDanger)
                statusMsg.visibility = View.VISIBLE
                return@makePrimaryButton
            }
            if (deviceKey.length < 8) {
                statusMsg.text = "Please enter a valid Device Key."
                statusMsg.setTextColor(colorDanger)
                statusMsg.visibility = View.VISIBLE
                return@makePrimaryButton
            }

            cfg.serverUrl = serverUrl
            cfg.deviceKey = deviceKey
            cfg.deviceSecret = deviceSecret
            cfg.enabled = true
            editingSetup = false

            if (!hasSmsPermission()) {
                requestSmsPermission()
            }

            SyncJobService.schedulePeriodic(this)
            SyncJobService.scheduleNow(this)

            statusMsg.text = "Verifying connection with server..."
            statusMsg.setTextColor(colorMuted)
            statusMsg.visibility = View.VISIBLE

            executor.execute {
                val ok = try {
                    val fetched = ApiClient.fetchConfig(cfg)
                    val beat = ApiClient.sendHeartbeat(cfg, readBatteryPct())
                    fetched || beat
                } catch (_: Exception) {
                    false
                }
                runOnUiThread {
                    if (ok) {
                        toast("Device connected and active.")
                    } else {
                        toast("Saved locally. Will retry sync when server is reachable.")
                    }
                    renderScreen()
                }
            }
        }
        card.addView(activateBtn)
        card.addView(spacer(8))
        card.addView(statusMsg)

        if (cfg.deviceKey.isNotEmpty()) {
            card.addView(spacer(8))
            card.addView(
                makeGhostButton("Back to Status") {
                    editingSetup = false
                    renderScreen()
                },
            )
        }

        rootContainer.addView(card)
        rootContainer.addView(spacer(12))
        rootContainer.addView(
            makeFooterNote("Only whitelisted senders are forwarded. TLS enforced."),
        )
    }

    // -------------------------------------------------------------------------
    // 3. Status Screen
    // -------------------------------------------------------------------------
    private fun renderStatusView() {
        rootContainer.removeAllViews()
        rootContainer.addView(buildHeader("Device Status"))

        // Update prompt if server enforces a newer version
        if (isVersionOlder(BuildConfig.VERSION_NAME, cfg.minAppVersion)) {
            val updateCard = makeBannerCard(
                "Update Available",
                "Minimum required version is v${cfg.minAppVersion} (installed v${BuildConfig.VERSION_NAME}). " +
                    "Please download the latest APK from your dashboard.",
                colorWarningSoft,
                colorWarning,
            )
            rootContainer.addView(updateCard)
            rootContainer.addView(spacer(12))
        }

        // Permission warning banner if revoked
        if (!hasSmsPermission()) {
            val permCard = makeCard()
            permCard.addView(
                makePillBox(
                    "RECEIVE_SMS permission is off. Payment SMS cannot be captured.",
                    colorDangerSoft,
                    colorDanger,
                ),
            )
            permCard.addView(spacer(10))
            permCard.addView(makePrimaryButton("Grant SMS Permission") { requestSmsPermission() })
            rootContainer.addView(permCard)
            rootContainer.addView(spacer(12))
        }

        // Toggle Card
        val toggleCard = makeCard()
        val toggleRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val stateCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val stateBadgeText = if (cfg.enabled) "Forwarding Active" else "Forwarding Paused"
        val stateBadge = TextView(this).apply {
            text = stateBadgeText
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(if (cfg.enabled) colorSuccess else colorWarning)
        }
        val stateSub = TextView(this).apply {
            text = "Key: ${maskKey(cfg.deviceKey)}"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setTextColor(colorMuted)
            typeface = Typeface.MONOSPACE
        }
        stateCol.addView(stateBadge)
        stateCol.addView(stateSub)

        val powerSwitch = Switch(this).apply {
            isChecked = cfg.enabled
            setOnCheckedChangeListener { _, checked ->
                cfg.enabled = checked
                if (checked) {
                    if (!hasSmsPermission()) {
                        requestSmsPermission()
                    }
                    SyncJobService.schedulePeriodic(this@MainActivity)
                    SyncJobService.scheduleNow(this@MainActivity)
                    toast("SMS forwarding enabled.")
                } else {
                    toast("SMS forwarding paused.")
                }
                renderStatusView()
            }
        }
        toggleRow.addView(stateCol)
        toggleRow.addView(powerSwitch)
        toggleCard.addView(toggleRow)
        toggleCard.addView(spacer(10))
        toggleCard.addView(
            makeBody(
                "Last upload: ${formatTimestamp(cfg.lastUploadAt)}\n" +
                    "Whitelist: ${cfg.whitelistCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }.joinToString(", ")}",
            ),
        )
        rootContainer.addView(toggleCard)
        rootContainer.addView(spacer(12))

        // Counters Row
        val pendingCount = db.countPending()
        val countersRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
        }
        countersRow.addView(makeStatTile("Sent", cfg.sentCount.toString(), colorSuccess, colorSuccessSoft))
        countersRow.addView(horizontalSpacer(8))
        countersRow.addView(makeStatTile("Queued", pendingCount.toString(), colorPrimary, colorPrimarySoft))
        countersRow.addView(horizontalSpacer(8))
        countersRow.addView(makeStatTile("Failed", cfg.failedCount.toString(), colorDanger, colorDangerSoft))
        rootContainer.addView(countersRow)
        rootContainer.addView(spacer(12))

        // Quick Actions Card
        val actionsCard = makeCard()
        actionsCard.addView(makeTitle("Actions"))
        actionsCard.addView(spacer(10))

        val testBtn = makePrimaryButton("Send test") {
            toast("Sending heartbeat test...")
            executor.execute {
                val ok = try {
                    val beat = ApiClient.sendHeartbeat(cfg, readBatteryPct())
                    val fetched = ApiClient.fetchConfig(cfg)
                    if (beat) cfg.lastUploadAt = System.currentTimeMillis()
                    beat || fetched
                } catch (_: Exception) {
                    false
                }
                runOnUiThread {
                    toast(if (ok) "Test successful! Server responded." else "Test failed. Check URL, key, or internet.")
                    renderStatusView()
                }
            }
        }
        actionsCard.addView(testBtn)
        actionsCard.addView(spacer(8))

        val syncBtn = makeSecondaryButton("Sync queued SMS ($pendingCount)") {
            SyncJobService.scheduleNow(this)
            toast("Sync scheduled.")
        }
        actionsCard.addView(syncBtn)
        actionsCard.addView(spacer(8))

        val batteryBtn = makeSecondaryButton("Battery & Autostart help") {
            showBatteryAndAutostartDialog()
        }
        actionsCard.addView(batteryBtn)
        actionsCard.addView(spacer(8))

        val editBtn = makeGhostButton("Edit server / device key") {
            editingSetup = true
            renderScreen()
        }
        actionsCard.addView(editBtn)
        rootContainer.addView(actionsCard)
        rootContainer.addView(spacer(12))

        // Last 20 masked SMS history
        val historyCard = makeCard()
        historyCard.addView(makeTitle("Recent SMS (last 20, masked)"))
        historyCard.addView(spacer(8))
        val items = db.getLast20()
        if (items.isEmpty()) {
            historyCard.addView(
                makeBody("No payment SMS forwarded yet. Matching SMS from whitelisted senders appear here."),
            )
        } else {
            items.forEachIndexed { idx, (sender, preview, status) ->
                val row = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(0, dp(8), 0, dp(8))
                }
                val top = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }
                val senderTv = TextView(this).apply {
                    text = sender
                    typeface = Typeface.DEFAULT_BOLD
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                    setTextColor(colorText)
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                }
                val statusTv = TextView(this).apply {
                    text = status.uppercase(Locale.US)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 10f)
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(if (status == "sent") colorSuccess else colorWarning)
                }
                top.addView(senderTv)
                top.addView(statusTv)

                val bodyTv = TextView(this).apply {
                    text = preview
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    setTextColor(colorMuted)
                    typeface = Typeface.MONOSPACE
                    setPadding(0, dp(2), 0, 0)
                }
                row.addView(top)
                row.addView(bodyTv)
                historyCard.addView(row)
                if (idx < items.lastIndex) {
                    val divider = View(this).apply {
                        setBackgroundColor(colorBorder)
                        layoutParams = LinearLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            dp(1),
                        )
                    }
                    historyCard.addView(divider)
                }
            }
        }
        rootContainer.addView(historyCard)
        rootContainer.addView(spacer(16))

        // Wipe / Stop button
        val wipeBtn = makeDangerButton("Stop and delete data") {
            AlertDialog.Builder(this)
                .setTitle("Stop and delete data?")
                .setMessage(
                    "This turns off SMS forwarding, cancels scheduled syncs, deletes the device key, " +
                        "and wipes all queued SMS and history from this phone.",
                )
                .setPositiveButton("Delete all") { _, _ ->
                    SyncJobService.cancelAll(this)
                    db.wipeAll()
                    cfg.clearAll()
                    editingSetup = false
                    toast("All local data deleted.")
                    renderScreen()
                }
                .setNegativeButton("Cancel", null)
                .show()
        }
        rootContainer.addView(wipeBtn)
        rootContainer.addView(spacer(10))
        rootContainer.addView(makeFooterNote("PayNest Verify v${BuildConfig.VERSION_NAME}"))
    }

    // -------------------------------------------------------------------------
    // Helpers: Permissions, Battery/Autostart, Network Callback
    // -------------------------------------------------------------------------
    private fun hasSmsPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun requestSmsPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            requestPermissions(arrayOf(Manifest.permission.RECEIVE_SMS), REQ_SMS_PERMISSION)
        }
    }

    @SuppressLint("BatteryLife")
    private fun showBatteryAndAutostartDialog() {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        val ignoring = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pm.isIgnoringBatteryOptimizations(packageName)
        } else {
            true
        }
        val stateLine = if (ignoring) {
            "Battery optimization is already disabled for PayNest Verify."
        } else {
            "Battery optimization is ON. Turning it off prevents Android from delaying SMS uploads."
        }
        val guide = "$stateLine\n\n" +
            "Xiaomi / MIUI / Redmi / Poco:\n" +
            "1. Settings → Apps → Permissions → Autostart → enable PayNest Verify.\n" +
            "2. App Info → Battery saver → select \"No restrictions\".\n\n" +
            "Oppo / Realme / Vivo:\n" +
            "Allow Background Activity & Auto-launch in Battery settings."

        AlertDialog.Builder(this)
            .setTitle("Battery & Autostart Help")
            .setMessage(guide)
            .setPositiveButton("Open Battery Setting") { _, _ ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    try {
                        val intent = Intent(
                            Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:$packageName"),
                        )
                        startActivity(intent)
                    } catch (_: Exception) {
                        try {
                            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                        } catch (_: Exception) {
                            toast("Could not open battery settings on this device.")
                        }
                    }
                }
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun registerNetworkFlushCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || networkCallback != null) return
        val cm = getSystemService(CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                if (cfg.enabled && cfg.deviceKey.isNotEmpty() && db.countPending() > 0) {
                    SyncJobService.scheduleNow(this@MainActivity)
                }
            }
        }
        try {
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            cm.registerNetworkCallback(req, cb)
            networkCallback = cb
        } catch (_: Exception) {
            networkCallback = null
        }
    }

    private fun unregisterNetworkFlushCallback() {
        val cb = networkCallback ?: return
        networkCallback = null
        val cm = getSystemService(CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        try {
            cm.unregisterNetworkCallback(cb)
        } catch (_: Exception) {
            // Already unregistered
        }
    }

    private fun readBatteryPct(): Int {
        val intent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        return if (level >= 0 && scale > 0) (level * 100) / scale else 0
    }

    private fun openExternalUrl(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: Exception) {
            toast("No browser available to open $url")
        }
    }

    private fun formatTimestamp(ms: Long): String {
        if (ms <= 0L) return "Never"
        return SimpleDateFormat("dd MMM, hh:mm a", Locale.US).format(Date(ms))
    }

    private fun maskKey(key: String): String {
        return if (key.length <= 10) "••••" else "${key.take(6)}••••${key.takeLast(4)}"
    }

    private fun isVersionOlder(current: String, minRequired: String): Boolean {
        val cur = current.split(".").map { it.toIntOrNull() ?: 0 }
        val req = minRequired.split(".").map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(cur.size, req.size)
        for (i in 0 until maxLen) {
            val c = cur.getOrElse(i) { 0 }
            val r = req.getOrElse(i) { 0 }
            if (c < r) return true
            if (c > r) return false
        }
        return false
    }

    private fun toast(msg: String) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    }

    // -------------------------------------------------------------------------
    // Minimal Programmatic UI Builders
    // -------------------------------------------------------------------------
    private fun buildHeader(subtitle: String): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, 0, 0, dp(16))
            addView(
                TextView(this@MainActivity).apply {
                    text = "PayNest Verify"
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(colorText)
                },
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = subtitle
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                    setTextColor(colorMuted)
                },
            )
        }
    }

    private fun makeCard(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val p = dp(16)
            setPadding(p, p, p, p)
            background = GradientDrawable().apply {
                setColor(colorCard)
                cornerRadius = dp(14).toFloat()
                setStroke(dp(1), colorBorder)
            }
        }
    }

    private fun makeBannerCard(title: String, msg: String, bg: Int, fg: Int): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val p = dp(14)
            setPadding(p, p, p, p)
            background = GradientDrawable().apply {
                setColor(bg)
                cornerRadius = dp(12).toFloat()
                setStroke(dp(1), fg)
            }
            addView(
                TextView(this@MainActivity).apply {
                    text = title
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(fg)
                },
            )
            addView(spacer(4))
            addView(
                TextView(this@MainActivity).apply {
                    text = msg
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                    setTextColor(colorText)
                },
            )
        }
    }

    private fun makeStatTile(label: String, value: String, fg: Int, bg: Int): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            val p = dp(12)
            setPadding(p, p, p, p)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            background = GradientDrawable().apply {
                setColor(bg)
                cornerRadius = dp(12).toFloat()
            }
            addView(
                TextView(this@MainActivity).apply {
                    text = value
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(fg)
                },
            )
            addView(
                TextView(this@MainActivity).apply {
                    text = label
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    setTextColor(colorMuted)
                },
            )
        }
    }

    private fun makeTitle(text: String) = TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(colorText)
    }

    private fun makeLabel(text: String) = TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(colorText)
        setPadding(0, 0, 0, dp(4))
    }

    private fun makeBody(text: String) = TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        setTextColor(colorMuted)
        setLineSpacing(dp(2).toFloat(), 1.15f)
    }

    private fun makeFooterNote(text: String) = TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
        setTextColor(colorMuted)
        gravity = Gravity.CENTER
    }

    private fun makePillBox(text: String, bg: Int, fg: Int) = TextView(this).apply {
        this.text = text
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(fg)
        val p = dp(10)
        setPadding(p, p, p, p)
        background = GradientDrawable().apply {
            setColor(bg)
            cornerRadius = dp(8).toFloat()
        }
    }

    private fun makeInput(hint: String, value: String, inputType: Int) = EditText(this).apply {
        this.hint = hint
        setText(value)
        this.inputType = inputType
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        setTextColor(colorText)
        setHintTextColor(colorMuted)
        val p = dp(12)
        setPadding(p, p, p, p)
        background = GradientDrawable().apply {
            setColor(colorBg)
            cornerRadius = dp(10).toFloat()
            setStroke(dp(1), colorBorder)
        }
    }

    private fun makePrimaryButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(Color.WHITE)
        background = GradientDrawable().apply {
            setColor(colorPrimary)
            cornerRadius = dp(10).toFloat()
        }
        setOnClickListener { onClick() }
    }

    private fun makeSecondaryButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(colorText)
        background = GradientDrawable().apply {
            setColor(colorBg)
            cornerRadius = dp(10).toFloat()
            setStroke(dp(1), colorBorder)
        }
        setOnClickListener { onClick() }
    }

    private fun makeGhostButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        setTextColor(colorPrimary)
        background = null
        setOnClickListener { onClick() }
    }

    private fun makeDangerButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        typeface = Typeface.DEFAULT_BOLD
        setTextColor(colorDanger)
        background = GradientDrawable().apply {
            setColor(colorDangerSoft)
            cornerRadius = dp(10).toFloat()
            setStroke(dp(1), colorDanger)
        }
        setOnClickListener { onClick() }
    }

    private fun spacer(heightDp: Int) = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(heightDp))
    }

    private fun horizontalSpacer(widthDp: Int) = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(dp(widthDp), 1)
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics,
        ).toInt()
    }

    companion object {
        private const val REQ_SMS_PERMISSION = 4201
    }
}
