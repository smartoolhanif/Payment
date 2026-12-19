package com.paynest.verify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!ApiClient.isPaired(context)) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val sender = messages[0].originatingAddress?.trim().orEmpty()
        if (sender.isEmpty()) return

        // Strictly drop personal SMS & OTPs — only whitelisted MFS senders are ever queued.
        val upperSender = sender.uppercase()
        val allowed = ApiClient.whitelist(context)
        if (allowed.none { upperSender == it || upperSender.endsWith(it) }) {
            return
        }

        val fullBody = messages.joinToString("") { it.messageBody ?: "" }.trim()
        if (fullBody.isEmpty()) return

        val simSlot = intent.getIntExtra("slot", intent.getIntExtra("subscription", 0)).coerceIn(0, 1)
        val receivedSec = (messages[0].timestampMillis.takeIf { it > 0 } ?: System.currentTimeMillis()) / 1000L

        QueueDb(context).enqueue(sender, fullBody, simSlot, receivedSec)
        SyncJobService.scheduleImmediate(context)
    }
}
