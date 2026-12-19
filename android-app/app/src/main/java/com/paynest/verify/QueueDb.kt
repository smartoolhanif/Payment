package com.paynest.verify

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.security.MessageDigest

data class QueuedSms(
    val id: Long,
    val sender: String,
    val body: String,
    val simSlot: Int,
    val receivedAtSec: Long,
    val smsHash: String,
)

class QueueDb(ctx: Context) : SQLiteOpenHelper(ctx, "paynest_queue.db", null, 1) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS sms_queue (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender TEXT NOT NULL,
                body TEXT NOT NULL,
                sim_slot INTEGER NOT NULL DEFAULT 0,
                received_at INTEGER NOT NULL,
                sms_hash TEXT NOT NULL UNIQUE
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {}

    fun enqueue(sender: String, body: String, simSlot: Int, receivedAtSec: Long): Boolean {
        val hash = sha256("$sender|$body|$receivedAtSec")
        val cv = ContentValues().apply {
            put("sender", sender)
            put("body", body)
            put("sim_slot", simSlot)
            put("received_at", receivedAtSec)
            put("sms_hash", hash)
        }
        return writableDatabase.insertWithOnConflict("sms_queue", null, cv, SQLiteDatabase.CONFLICT_IGNORE) != -1L
    }

    fun pending(limit: Int = 25): List<QueuedSms> {
        val out = mutableListOf<QueuedSms>()
        readableDatabase.rawQuery(
            "SELECT id, sender, body, sim_slot, received_at, sms_hash FROM sms_queue ORDER BY id ASC LIMIT ?",
            arrayOf(limit.toString())
        ).use { c ->
            while (c.moveToNext()) {
                out.add(QueuedSms(c.getLong(0), c.getString(1), c.getString(2), c.getInt(3), c.getLong(4), c.getString(5)))
            }
        }
        return out
    }

    fun deleteIds(ids: List<Long>) {
        if (ids.isEmpty()) return
        val placeholders = ids.joinToString(",") { "?" }
        writableDatabase.delete("sms_queue", "id IN ($placeholders)", ids.map { it.toString() }.toTypedArray())
    }

    fun count(): Int {
        readableDatabase.rawQuery("SELECT COUNT(*) FROM sms_queue", null).use { c ->
            return if (c.moveToFirst()) c.getInt(0) else 0
        }
    }

    fun clearAll() {
        writableDatabase.delete("sms_queue", null, null)
    }

    private fun sha256(s: String): String =
        MessageDigest.getInstance("SHA-256").digest(s.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
}
