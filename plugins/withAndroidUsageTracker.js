const { withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN_MODULE = `package com.scrollmeter.mobile

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Process
import android.provider.Settings
import com.facebook.react.bridge.*
import java.util.Calendar

class ScrollMeterUsageModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ScrollMeterUsage"

  @ReactMethod
  fun hasUsagePermission(promise: Promise) {
    try {
      val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        reactContext.packageName
      )
      promise.resolve(mode == AppOpsManager.MODE_ALLOWED)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openUsageAccessSettings() {
    val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    reactContext.startActivity(intent)
  }

  @ReactMethod
  fun getDailyShortFormUsage(promise: Promise) {
    try {
      val usageStatsManager =
        reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val cal = Calendar.getInstance()
      cal.set(Calendar.HOUR_OF_DAY, 0)
      cal.set(Calendar.MINUTE, 0)
      cal.set(Calendar.SECOND, 0)
      cal.set(Calendar.MILLISECOND, 0)
      val startTime = cal.timeInMillis
      val endTime = System.currentTimeMillis()

      val stats = usageStatsManager.queryUsageStats(
        UsageStatsManager.INTERVAL_DAILY,
        startTime,
        endTime
      )

      val packagePlatformMap = mapOf(
        "com.google.android.youtube" to "youtube",
        "com.instagram.android" to "instagram",
        "com.zhiliaoapp.musically" to "tiktok",
        "com.ss.android.ugc.trill" to "tiktok",
        "com.facebook.katana" to "facebook"
      )

      val result = Arguments.createArray()
      if (stats != null) {
        for (usage in stats) {
          val platform = packagePlatformMap[usage.packageName] ?: continue
          val totalSec = (usage.totalTimeInForeground / 1000L).toInt()
          if (totalSec > 0) {
            val map = Arguments.createMap()
            map.putString("platform", platform)
            map.putString("packageName", usage.packageName)
            map.putInt("totalForegroundSeconds", totalSec)
            map.putDouble("lastTimeUsed", usage.lastTimeUsed.toDouble())
            result.pushMap(map)
          }
        }
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("USAGE_STATS_ERROR", e.message, e)
    }
  }
}
`;

const KOTLIN_PACKAGE = `package com.scrollmeter.mobile

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ScrollMeterUsagePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(ScrollMeterUsageModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }
}
`;

function withAndroidUsageTracker(config) {
  config = withAndroidManifest(config, async (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }
    const permissions = manifest['uses-permission'] || [];
    const hasPerm = permissions.some(
      (p) => p.$['android:name'] === 'android.permission.PACKAGE_USAGE_STATS'
    );
    if (!hasPerm) {
      permissions.push({
        $: {
          'android:name': 'android.permission.PACKAGE_USAGE_STATS',
          'tools:ignore': 'ProtectedPermissions',
        },
      });
    }
    manifest['uses-permission'] = permissions;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkgDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'scrollmeter',
        'mobile'
      );
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'ScrollMeterUsageModule.kt'), KOTLIN_MODULE, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'ScrollMeterUsagePackage.kt'), KOTLIN_PACKAGE, 'utf8');
      return cfg;
    },
  ]);

  return config;
}

module.exports = withAndroidUsageTracker;
