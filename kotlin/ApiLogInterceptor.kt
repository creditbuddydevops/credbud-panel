package com.credbud.pulse

import okhttp3.Interceptor
import okhttp3.Response
import java.io.IOException

/**
 * OkHttp Interceptor measuring endpoint latencies, status codes and network faults.
 */
class ApiLogInterceptor : Interceptor {
    @Throws(IOException::class)
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val startNs = System.nanoTime()
        var response: Response? = null
        var exceptionMsg: String? = null

        try {
            response = chain.proceed(request)
            return response
        } catch (e: IOException) {
            exceptionMsg = e.javaClass.simpleName + ": " + e.message
            throw e
        } finally {
            val durationMs = (System.nanoTime() - startNs) / 1_000_000
            AppLogger.logApiCall(
                method = request.method,
                url = request.url.encodedPath,
                statusCode = response?.code ?: 0,
                durationMs = durationMs,
                exception = exceptionMsg
            )
        }
    }
}
