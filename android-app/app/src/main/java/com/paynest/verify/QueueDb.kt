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
    val receivedAt: String,
    val simSlot: Int,
    val smsHash: String,
    val attempts: Int,
)

class QueueDb(context: Context) : SQLiteOpenHelper(context, "paynest_queue.db", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS queue (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              sender TEXT NOT NULL,
              body TEXT NOT NULL,
              received_at TEXT NOT NULL,
              sim_slot INTEGER NOT NULL,
              sms_hash TEXT NOT NULL UNIQUE,
              attempts INTEGER NOT NULL DEFAULT 0,
              created_at INTEGER NOT NULL
            )
            """.trimIndent(),
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS history (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              sender TEXT NOT NULL,
              preview TEXT NOT NULL,
              status TEXT NOT NULL,
              created_at INTEGER NOT NULL
            )
            """.trimIndent(),
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS queue")
        db.execSQL("DROP TABLE IF EXISTS history")
        onCreate(db)
    }

    fun enqueue(sender: String, body: String, receivedAt: String, simSlot: Int): Boolean {
        val hash = sha256("$sender|$body|$receivedAt|$simSlot")
        val cv = ContentValues().apply {
            put("sender", sender)
            put("body", body)
            put("received_at", receivedAt)
            put("sim_slot", simSlot)
            put("sms_hash", hash)
            put("attempts", 0)
            put("created_at", System.currentTimeMillis())
        }
        val row = writableDatabase.insertWithOnConflict("queue", null, cv, SQLiteDatabase.CONFLICT_IGNORE)
        return row != -1L
    }

    fun listPending(limit: Int = 20): List<QueuedSms> {
        val out = mutableListOf<QueuedSms>()
        readableDatabase.rawQuery(
            "SELECT id, sender, body, received_at, sim_slot, sms_hash, attempts FROM queue ORDER BY id ASC LIMIT ?",
            arrayOf(limit.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                out.add(
                    QueuedSms(
                        id = c.getLong(0),
                        sender = c.getString(1),
                        body = c.getString(2),
                        receivedAt = c.getString(3),
                        simSlot = c.getInt(4),
                        smsHash = c.getString(5),
                        attempts = c.getInt(6),
                    ),
                )
            }
        }
        return out
    }

    fun countPending(): Int {
        readableDatabase.rawQuery("SELECT COUNT(*) FROM queue", null).use { c ->
            return if (c.moveToFirst()) c.getInt(0) else 0
        }
    }

    fun remove(id: Long) {
        writableDatabase.delete("queue", "id = ?", arrayOf(id.toString()))
    }

    fun incrementAttempt(id: Long) {
        writableDatabase.execSQL("UPDATE queue SET attempts = attempts + 1 WHERE id = ?", arrayOf(id))
    }

    fun logHistory(sender: String, body: String, status: String) {
        val masked = maskPreview(body)
        val cv = ContentValues().apply {
            put("sender", sender)
            put("preview", masked)
            put("status", status)
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insert("history", null, cv)
        // Retain only latest 20 entries
        writableDatabase.execSQL(
            "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 20)",
        )
    }

    fun getLast20(): List<Triple<String, String, String>> {
        val out = mutableListOf<Triple<String, String, String>>()
        readableDatabase.rawQuery(
            "SELECT sender, preview, status FROM history ORDER BY id DESC LIMIT 20",
            null,
        ).use { c ->
            while (c.moveToNext()) {
                out.add(Triple(c.getString(0), c.getString(1), c.getString(2)))
            }
        }
        return out
    }

    fun wipeAll() {
        writableDatabase.delete("queue", null, null)
        writableDatabase.delete("history", null, null)
    }

    private fun maskPreview(body: String): String {
        val redacted = body.replace(Regex("01\\d{9}")) { m ->
            "${m.value.take(4)}••••${m.value.takeLast(3)}"
        }
        return if (redacted.length > 72) "${redacted.take(72)}…" else redacted
    }

    private fun sha256(value: String): String {
        val md = MessageDigest.getInstance("SHA-256")
        return md.digest(value.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }
}
