package com.celltowers.app.celltower

import android.content.Context
import android.os.Build
import android.telephony.CellInfo
import android.telephony.CellInfoCdma
import android.telephony.CellInfoGsm
import android.telephony.CellInfoLte
import android.telephony.CellInfoNr
import android.telephony.CellInfoWcdma
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.util.Log

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.WritableMap

data class CellTowerSnapshot(
  val mcc: String?,
  val mnc: String?,
  val lac: Int?,
  val tac: Int?,
  val areaCode: Int?,
  val cellId: Double?,
  val pci: Int?,
  val radio: String,
  val operatorName: String?,
  val isRegistered: Boolean,
)

class CellTowerModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  companion object {
    private const val TAG = "CellTowerModule"
  }

  override fun getName(): String = "CellTowerModule"

  override fun getConstants(): MutableMap<String, Any> = mutableMapOf()

  @com.facebook.react.bridge.ReactMethod
  fun getCurrentCellInfo(promise: Promise) {
    try {
      Log.d(TAG, "getCurrentCellInfo:start")
      val snapshot = readCurrentCellTower()
      if (snapshot == null) {
        Log.d(TAG, "getCurrentCellInfo:empty")
        promise.resolve(null)
        return
      }

      Log.d(TAG, "getCurrentCellInfo:snapshot=$snapshot")
      promise.resolve(snapshot.toWritableMap())
    } catch (error: SecurityException) {
      Log.w(TAG, "getCurrentCellInfo:permission-error", error)
      promise.reject("CELL_TOWER_PERMISSION", "Cell info permission is missing or denied.", error)
    } catch (error: Throwable) {
      Log.e(TAG, "getCurrentCellInfo:error", error)
      promise.reject("CELL_TOWER_ERROR", error.message, error)
    }
  }

  private fun readCurrentCellTower(): CellTowerSnapshot? {
    val telephonyManager = reactContext.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
      ?: return null

    val subscriptionId = getPreferredSubscriptionId()
    val subscribedTelephonyManager = if (subscriptionId != null) {
      telephonyManager.createForSubscriptionId(subscriptionId)
    } else {
      telephonyManager
    }

    val cellInfoList = subscribedTelephonyManager.allCellInfo ?: telephonyManager.allCellInfo ?: return null
    Log.d(TAG, "readCurrentCellTower:cellInfoCount=${cellInfoList.size}")
    val cellInfo = cellInfoList.firstOrNull { it.isRegistered } ?: cellInfoList.firstOrNull() ?: return null
    Log.d(TAG, "readCurrentCellTower:selected=${cellInfo.javaClass.simpleName}, registered=${cellInfo.isRegistered}")

    return when (cellInfo) {
      is CellInfoLte -> {
        val identity = cellInfo.cellIdentity
        CellTowerSnapshot(
          mcc = identity.mccString,
          mnc = identity.mncString,
          lac = null,
          tac = identity.tac,
          areaCode = identity.tac,
          cellId = identity.ci.toDouble(),
          pci = identity.pci,
          radio = "lte",
          operatorName = telephonyManager.networkOperatorName,
          isRegistered = cellInfo.isRegistered,
        )
      }
      is CellInfoGsm -> {
        val identity = cellInfo.cellIdentity
        CellTowerSnapshot(
          mcc = identity.mccString,
          mnc = identity.mncString,
          lac = identity.lac,
          tac = null,
          areaCode = identity.lac,
          cellId = identity.cid.toDouble(),
          pci = null,
          radio = "gsm",
          operatorName = telephonyManager.networkOperatorName,
          isRegistered = cellInfo.isRegistered,
        )
      }
      is CellInfoWcdma -> {
        val identity = cellInfo.cellIdentity
        CellTowerSnapshot(
          mcc = identity.mccString,
          mnc = identity.mncString,
          lac = identity.lac,
          tac = null,
          areaCode = identity.lac,
          cellId = identity.cid.toDouble(),
          pci = identity.psc,
          radio = "wcdma",
          operatorName = telephonyManager.networkOperatorName,
          isRegistered = cellInfo.isRegistered,
        )
      }
      is CellInfoNr -> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
          Log.d(TAG, "readCurrentCellTower:nr-unsupported sdk=${Build.VERSION.SDK_INT}")
          return null
        }

        val identity = cellInfo.cellIdentity
        Log.d(
          TAG,
          "readCurrentCellTower:nr identityClass=${identity.javaClass.simpleName}"
        )
        CellTowerSnapshot(
          mcc = readStringField(identity, "mccString"),
          mnc = readStringField(identity, "mncString"),
          lac = null,
          tac = readIntField(identity, "tac"),
          areaCode = readIntField(identity, "tac"),
          cellId = readLongField(identity, "nci")?.toDouble(),
          pci = readIntField(identity, "pci"),
          radio = "nr",
          operatorName = telephonyManager.networkOperatorName,
          isRegistered = cellInfo.isRegistered,
        )
      }
      is CellInfoCdma -> {
        val identity = cellInfo.cellIdentity
        CellTowerSnapshot(
          mcc = null,
          mnc = null,
          lac = null,
          tac = null,
          areaCode = identity.networkId,
          cellId = identity.basestationId.toDouble(),
          pci = null,
          radio = "cdma",
          operatorName = telephonyManager.networkOperatorName,
          isRegistered = cellInfo.isRegistered,
        )
      }
      else -> null
    }
  }

  private fun getPreferredSubscriptionId(): Int? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      val activeSubId = SubscriptionManager.getDefaultDataSubscriptionId()
      if (activeSubId == SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
        null
      } else {
        activeSubId
      }
    } else {
      null
    }
  }

  private fun CellTowerSnapshot.toWritableMap(): WritableMap {
    return Arguments.createMap().apply {
      putNullableString("mcc", mcc)
      putNullableString("mnc", mnc)
      putNullableInt("lac", lac)
      putNullableInt("tac", tac)
      putNullableInt("areaCode", areaCode)
      putNullableDouble("cellId", cellId)
      putNullableInt("pci", pci)
      putString("radio", radio)
      putNullableString("operatorName", operatorName)
      putBoolean("isRegistered", isRegistered)
    }
  }
}

private fun WritableMap.putNullableString(name: String, value: String?) {
  if (value == null) {
    putNull(name)
  } else {
    putString(name, value)
  }
}

private fun WritableMap.putNullableInt(name: String, value: Int?) {
  if (value == null) {
    putNull(name)
  } else {
    putInt(name, value)
  }
}

private fun WritableMap.putNullableDouble(name: String, value: Double?) {
  if (value == null) {
    putNull(name)
  } else {
    putDouble(name, value)
  }
}

private fun readStringField(target: Any, fieldName: String): String? {
  return runCatching {
    val result = target.javaClass.getMethod("get${fieldName.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }}").invoke(target) as? String
    Log.d("CellTowerModule", "readStringField:$fieldName=$result")
    result
  }.getOrNull()
}

private fun readIntField(target: Any, fieldName: String): Int? {
  return runCatching {
    val value = target.javaClass.getMethod("get${fieldName.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }}").invoke(target)
    val result = when (value) {
      is Int -> value
      is Number -> value.toInt()
      else -> null
    }
    Log.d("CellTowerModule", "readIntField:$fieldName=$result")
    result
  }.getOrNull()
}

private fun readLongField(target: Any, fieldName: String): Long? {
  return runCatching {
    val value = target.javaClass.getMethod("get${fieldName.replaceFirstChar { if (it.isLowerCase()) it.titlecase() else it.toString() }}").invoke(target)
    val result = when (value) {
      is Long -> value
      is Number -> value.toLong()
      else -> null
    }
    Log.d("CellTowerModule", "readLongField:$fieldName=$result")
    result
  }.getOrNull()
}