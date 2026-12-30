package com.credbud.pulse

import android.content.Context
import android.os.Build
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.*
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * Pulse AppLogger
 * - In-memory event batching (flushes on 20 events or every 30s)
 * - Automatic PII scrubbing (phone numbers, emails, tokens)
 * - Offline queueing & background retry support
 */
object AppLogger {
    private const val BATCH_SIZE_THRESHOLD = 20
    private const val FLUSH_INTERVAL_MS = 30_000L

    private var ingestUrl = "https://pulse.credbud.com/api/ingest"
    private var apiKey = ""
    private var appVersion = "2.4.0"
    private var userId: String? = null
    private var sessionId = UUID.randomUUID().toString()

    private val eventQueue = ConcurrentLinkedQueue<JSONObject>()
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())

    fun initialize(context: Context, ingestEndpoint: String, key: String, version: String) {
        this.ingestUrl = ingestEndpoint
        this.apiKey = key
        this.appVersion = version

        // Scheduled flush ticker
        scope.launch {
            while (isActive) {
                delay(FLUSH_INTERVAL_MS)
                flush()
            }
        }
    }

    fun setUserId(uid: String?) {
        this.userId = uid
    }

    fun log(level: String, tag: String, message: String, exception: Throwable? = null) {
        val entry = JSONObject().apply {
            put("level", level)
            put("tag", tag)
            put("message", scrubPii(message))
            put("userId", userId)
            put("sessionId", sessionId)
            put("appVersion", appVersion)
            put("device", "${Build.MANUFACTURER} ${Build.MODEL}")
            put("androidVersion", "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            put("timestamp", SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date()))

            if (exception != null) {
                put("exception", exception.javaClass.name)
                put("stackTrace", exception.stackTraceToString())
            }
        }

        eventQueue.add(entry)
        if (eventQueue.size >= BATCH_SIZE_THRESHOLD) {
            scope.launch { flush() }
        }
    }

    fun logApiCall(method: String, url: String, statusCode: Int, durationMs: Long, exception: String?) {
        val level = if (statusCode in 200..399) "INFO" else "ERROR"
        val entry = JSONObject().apply {
            put("level", level)
            put("tag", "ApiCall")
            put("message", "$method $url -> $statusCode (${durationMs}ms)")
            put("method", method)
            put("url", url)
            put("statusCode", statusCode)
            put("durationMs", durationMs)
            put("userId", userId)
            put("sessionId", sessionId)
            put("appVersion", appVersion)
            put("device", "${Build.MANUFACTURER} ${Build.MODEL}")
            put("androidVersion", "Android ${Build.VERSION.RELEASE}")
            put("timestamp", SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date()))
            if (exception != null) {
                put("exception", exception)
            }
        }
        eventQueue.add(entry)
        if (eventQueue.size >= BATCH_SIZE_THRESHOLD) {
            scope.launch { flush() }
        }
    }

    @Synchronized
    fun flush() {
        if (eventQueue.isEmpty()) return

        val batchList = mutableListOf<JSONObject>()
        while (!eventQueue.isEmpty() && batchList.size < 50) {
            eventQueue.poll()?.let { batchList.add(it) }
        }

        if (batchList.isEmpty()) return

        try {
            val payload = JSONObject().apply {
                val array = JSONArray()
                batchList.forEach { array.put(it) }
                put("batch", array)
            }

            val conn = URL(ingestUrl).openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("x-api-key", apiKey)
            conn.doOutput = true
            conn.connectTimeout = 8000
            conn.readTimeout = 8000

            OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }

            if (conn.responseCode !in 200..299) {
                // Re-queue on temporary failure
                batchList.forEach { eventQueue.add(it) }
            }
        } catch (e: Exception) {
            // Restore batch for next cycle
            batchList.forEach { eventQueue.add(it) }
        }
    }

    private fun scrubPii(text: String): String {
        return text
            .replace(Regex("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,6}"), "***@***.***")
            .replace(Regex("(?:\\+?\\d{1,3})?[-.\\s]?\\d{10}"), "**********")
            .replace(Regex("(?:Bearer\\s+)[a-zA-Z0-9._-]+"), "Bearer **********")
    }
}
