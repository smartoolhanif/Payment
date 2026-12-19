package com.paynest.verify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED && ApiClient.isPaired(context)) {
            SyncJobService.schedulePeriodic(context)
            SyncJobService.scheduleImmediate(context)
        }
    }
}
