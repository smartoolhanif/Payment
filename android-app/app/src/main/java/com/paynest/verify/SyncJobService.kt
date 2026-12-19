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
import kotlin.concurrent.thread

class SyncJobService : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread {
            val db = QueueDb(applicationContext)
            var allOk = true
            try {
                if (ApiClient.isPaired(applicationContext)) {
                    ApiClient.syncConfig(applicationContext)
                    val batch = db.pending(25)
                    if (batch.isNotEmpty()) {
                        val uploaded = ApiClient.uploadSmsBatch(applicationContext, batch)
                        if (uploaded) {
                            db.deleteIds(batch.map { it.id })
                        } else {
                            allOk = false
                        }
                    }
                    ApiClient.sendHeartbeat(applicationContext, readBattery(applicationContext), db.count())
                }
            } catch (_: Exception) {
                allOk = false
            }
            jobFinished(params, !allOk)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean = true

    companion object {
        private const val JOB_PERIODIC = 1001
        private const val JOB_IMMEDIATE = 1002

        fun schedulePeriodic(ctx: Context) {
            val js = ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
            val info = JobInfo.Builder(JOB_PERIODIC, ComponentName(ctx, SyncJobService::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L)
                .setPersisted(true)
                .build()
            js.schedule(info)
        }

        fun scheduleImmediate(ctx: Context) {
            val js = ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
            val info = JobInfo.Builder(JOB_IMMEDIATE, ComponentName(ctx, SyncJobService::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(15_000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .build()
            js.schedule(info)
        }

        fun cancelAll(ctx: Context) {
            val js = ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler
            js.cancelAll()
        }

        private fun readBattery(ctx: Context): Int {
            val bm = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val level = bm?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = bm?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
            return if (level >= 0 && scale > 0) (level * 100) / scale else 100
        }
    }
}
