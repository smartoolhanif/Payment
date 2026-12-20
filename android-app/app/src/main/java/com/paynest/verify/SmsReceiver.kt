package com.paynest.verify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val cfg = Config(context)
        if (!cfg.consentAccepted || !cfg.enabled || cfg.deviceKey.isEmpty()) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (messages.isEmpty()) return

        // Concatenate multi-part SMS from the same originating address
        val sender = messages[0].originatingAddress ?: return
        // STRICT ON-DEVICE WHITELIST: unrelated / OTP / personal SMS never leave the phone!
        if (!cfg.isSenderAllowed(sender)) return

        val fullBody = messages.joinToString("") { it.messageBody ?: "" }
        val simSlot = intent.getIntExtra("slot", intent.getIntExtra("simId", intent.getIntExtra("subscription", 0)))
        val receivedAt = isoNow()

        val db = QueueDb(context)
        if (db.enqueue(sender, fullBody, receivedAt, simSlot)) {
            db.logHistory(sender, fullBody, "queued")
            SyncJobService.scheduleNow(context)
        }
    }

    private fun isoNow(): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date())
    }
}
