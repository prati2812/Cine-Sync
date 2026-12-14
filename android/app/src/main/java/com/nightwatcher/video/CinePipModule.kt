package com.nightwatcher.video

import android.app.Activity
import android.app.PictureInPictureParams
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import android.util.Rational
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class CinePipModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    init {
        instance = this
    }

    override fun getName(): String = "CinePipModule"

    companion object {
        private const val TAG = "CinePipModule"
        private var instance: CinePipModule? = null
        private var isAutoPipEnabled: Boolean = false
        private var cachedWidth: Int = 16
        private var cachedHeight: Int = 9

        fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean) {
            instance?.sendPipStatusEvent(isInPictureInPictureMode)
        }

        fun onUserLeaveHint(activity: Activity) {
            if (isAutoPipEnabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
                    try {
                        val rational = Rational(cachedWidth.coerceIn(1, 1000), cachedHeight.coerceIn(1, 1000))
                        val builder = PictureInPictureParams.Builder().setAspectRatio(rational)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            builder.setAutoEnterEnabled(true)
                            builder.setSeamlessResizeEnabled(true)
                        }
                        activity.enterPictureInPictureMode(builder.build())
                    } catch (e: Exception) {
                        Log.e(TAG, "Error in onUserLeaveHint enterPictureInPictureMode", e)
                    }
                }
            }
        }
    }

    private fun sendPipStatusEvent(isInPictureInPictureMode: Boolean) {
        if (reactApplicationContext.hasActiveReactInstance()) {
            val params = Arguments.createMap().apply {
                putBoolean("isInPictureInPictureMode", isInPictureInPictureMode)
            }
            reactApplicationContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onPictureInPictureStatusChanged", params)
        }
    }

    @ReactMethod
    fun isPictureInPictureSupported(promise: Promise) {
        val supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                reactApplicationContext.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
        promise.resolve(supported)
    }

    @ReactMethod
    fun isPictureInPictureMode(promise: Promise) {
        val activity = currentActivity
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activity != null) {
            promise.resolve(activity.isInPictureInPictureMode)
        } else {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun enterPictureInPicture(aspectRatioWidth: Double, aspectRatioHeight: Double, promise: Promise) {
        val activity = currentActivity
        if (activity == null) {
            promise.reject("E_NO_ACTIVITY", "Current activity is null")
            return
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            promise.reject("E_NOT_SUPPORTED", "Picture-in-Picture requires Android 8.0 (API 26) or higher")
            return
        }

        if (!activity.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
            promise.reject("E_NOT_SUPPORTED", "Device hardware does not support Picture-in-Picture")
            return
        }

        activity.runOnUiThread {
            try {
                val w = if (aspectRatioWidth > 0) aspectRatioWidth.toInt() else 16
                val h = if (aspectRatioHeight > 0) aspectRatioHeight.toInt() else 9
                cachedWidth = w
                cachedHeight = h

                val rational = Rational(w.coerceIn(1, 1000), h.coerceIn(1, 1000))
                val builder = PictureInPictureParams.Builder()
                    .setAspectRatio(rational)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    builder.setAutoEnterEnabled(true)
                    builder.setSeamlessResizeEnabled(true)
                }

                val entered = activity.enterPictureInPictureMode(builder.build())
                promise.resolve(entered)
            } catch (e: Exception) {
                promise.reject("E_PIP_FAILED", "Failed to enter Picture-in-Picture: ${e.message}", e)
            }
        }
    }

    @ReactMethod
    fun setAutoEnterEnabled(enabled: Boolean, aspectRatioWidth: Double, aspectRatioHeight: Double, promise: Promise) {
        isAutoPipEnabled = enabled
        val w = if (aspectRatioWidth > 0) aspectRatioWidth.toInt() else 16
        val h = if (aspectRatioHeight > 0) aspectRatioHeight.toInt() else 9
        cachedWidth = w
        cachedHeight = h

        val activity = currentActivity
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && activity != null) {
            activity.runOnUiThread {
                try {
                    val rational = Rational(w.coerceIn(1, 1000), h.coerceIn(1, 1000))
                    val builder = PictureInPictureParams.Builder()
                        .setAspectRatio(rational)
                        .setAutoEnterEnabled(enabled)
                        .setSeamlessResizeEnabled(true)
                    activity.setPictureInPictureParams(builder.build())
                    promise.resolve(true)
                } catch (e: Exception) {
                    promise.resolve(false)
                }
            }
        } else {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for RN built-in Event Emitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for RN built-in Event Emitter
    }
}

