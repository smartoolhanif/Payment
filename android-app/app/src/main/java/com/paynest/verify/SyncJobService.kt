package com.paynest.verify

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import java.util.concurrent.Executors

class SyncJobService : JobService() {
    private val executor = Executors.newSingleThreadExecutor()

    override fun onStartJob(params: JobParameters): Boolean {
        executor.execute {
            val cfg = Config(this)
            val db = QueueDb(this)
            if (cfg.enabled && cfg.deviceKey.isNotEmpty()) {
                try {
                    ApiClient.fetchConfig(cfg)
                    ApiClient.sendHeartbeat(cfg, readBatteryPct())
                    val pending = db.listPending(20)
                    for (sms in pending) {
                        if (ApiClient.uploadSms(cfg, sms)) {
                            db.remove(sms.id)
                            db.logHistory(sms.sender, sms.body, "sent")
                            cfg.sentCount += 1
                            cfg.lastUploadAt = System.currentTimeMillis()
                        } else {
                            db.incrementAttempt(sms.id)
                            cfg.failedCount += 1
                        }
                    }
                } catch (_: Exception) {
                    cfg.failedCount += 1
                }
            }
            val needsRetry = db.countPending() > 0
            jobFinished(params, needsRetry)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true

    private fun readBatteryPct(): Int {
        val intent = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        return if (level >= 0 && scale > 0) (level * 100) / scale else 0
    }

    companion object {
        private const val JOB_NOW = 1001
        private const val JOB_PERIODIC = 1002

        fun scheduleNow(context: Context) {
            val js = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
            val info = JobInfo.Builder(JOB_NOW, ComponentName(context, SyncJobService::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(30_000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .build()
            js.schedule(info)
        }

        fun schedulePeriodic(context: Context) {
            val js = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
            val info = JobInfo.Builder(JOB_PERIODIC, ComponentName(context, SyncJobService::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L) // 15-min heartbeat & queue flush
                .setPersisted(true)
                .build()
            js.schedule(info)
        }

        fun cancelAll(context: Context) {
            val js = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
            js.cancel(JOB_NOW)
            js.cancel(JOB_PERIODIC)
        }
    }
}
