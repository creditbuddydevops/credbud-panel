package com.credbud.pulse

import android.app.Activity
import android.app.Application
import android.os.Bundle
import kotlinx.coroutines.*

/**
 * PulseClient: Entry point for Android App Observability.
 * Manages foreground lifecycle, 60s active-now heartbeats, and session boundary tracking.
 */
class PulseClient private constructor(
    private val application: Application,
    private val ingestUrl: String,
    private val apiKey: String,
    private val appVersion: String
) : Application.ActivityLifecycleCallbacks {

    private var foregroundActivityCount = 0
    private var heartbeatJob: Job? = null
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())

    init {
        AppLogger.initialize(application, ingestUrl, apiKey, appVersion)
        PulseCrashHandler.install()
        application.registerActivityLifecycleCallbacks(this)
    }

    override fun onActivityStarted(activity: Activity) {
        foregroundActivityCount++
        if (foregroundActivityCount == 1) {
            onEnterForeground()
        }
    }

    override fun onActivityStopped(activity: Activity) {
        foregroundActivityCount--
        if (foregroundActivityCount == 0) {
            onEnterBackground()
        }
    }

    private fun onEnterForeground() {
        AppLogger.log("INFO", "PulseLifecycle", "App transitioned to foreground")
        startHeartbeat()
    }

    private fun onEnterBackground() {
        AppLogger.log("INFO", "PulseLifecycle", "App transitioned to background")
        stopHeartbeat()
        scope.launch { AppLogger.flush() }
    }

    private fun startHeartbeat() {
        heartbeatJob?.cancel()
        heartbeatJob = scope.launch {
            while (isActive) {
                AppLogger.log("DEBUG", "PulseHeartbeat", "Session active heartbeat ping")
                delay(60_000L) // 60s ping for Real-time Active Users
            }
        }
    }

    private fun stopHeartbeat() {
        heartbeatJob?.cancel()
        heartbeatJob = null
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
    override fun onActivityResumed(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}

    companion object {
        @Volatile
        private var instance: PulseClient? = null

        fun initialize(
            application: Application,
            ingestUrl: String = "https://pulse.credbud.com/api/ingest",
            apiKey: String,
            appVersion: String
        ): PulseClient {
            return instance ?: synchronized(this) {
                instance ?: PulseClient(application, ingestUrl, apiKey, appVersion).also {
                    instance = it
                }
            }
        }

        fun track(eventName: String, params: Map<String, Any> = emptyMap()) {
            AppLogger.log("INFO", "Analytics", "Event: $eventName params=$params")
        }
    }
}
