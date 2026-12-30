package com.credbud.pulse

import android.os.Handler
import android.os.Looper

/**
 * Pulse Crash Handler & ANR Watchdog
 * Captures uncaught exceptions on the main thread and logs FATAL events before app termination.
 */
class PulseCrashHandler(
    private val defaultHandler: Thread.UncaughtExceptionHandler?
) : Thread.UncaughtExceptionHandler {

    override fun uncaughtException(thread: Thread, throwable: Throwable) {
        try {
            // Immediate synchronous flush for fatal crashes
            AppLogger.log("FATAL", "PulseCrashHandler", "Uncaught exception on thread ${thread.name}", throwable)
            AppLogger.flush()
        } catch (ignored: Exception) {
        } finally {
            // Hand off to default system crash dialog / Firebase Crashlytics
            defaultHandler?.uncaughtException(thread, throwable)
        }
    }

    companion object {
        fun install() {
            val defaultHandler = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler(PulseCrashHandler(defaultHandler))
        }
    }
}
