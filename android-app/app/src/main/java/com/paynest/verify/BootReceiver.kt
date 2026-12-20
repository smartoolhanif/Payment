package com.paynest.verify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val cfg = Config(context)
        if (cfg.consentAccepted && cfg.enabled && cfg.deviceKey.isNotEmpty()) {
            SyncJobService.schedulePeriodic(context)
            SyncJobService.scheduleNow(context)
        }
    }
}
