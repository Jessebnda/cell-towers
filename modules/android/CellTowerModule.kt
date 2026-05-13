package com.celltowers.app

import android.content.Context
import android.os.Build
import android.telephony.*
import com.facebook.react.bridge.*

class CellTowerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "CellTowerModule"

    @ReactMethod
    fun getCurrentCellInfo(promise: Promise) {
        try {
            val tm = reactApplicationContext.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            if (tm == null) {
                promise.resolve(null)
                return
            }
            val cells = tm.allCellInfo ?: emptyList()
            val registered = cells.firstOrNull { it.isRegistered } ?: cells.firstOrNull()
            promise.resolve(registered?.let { cellInfoToMap(it) })
        } catch (e: SecurityException) {
            promise.reject("PERMISSION_DENIED", e.message, e)
        } catch (e: Exception) {
            promise.reject("CELL_INFO_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getAllCellInfo(promise: Promise) {
        try {
            val tm = reactApplicationContext.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            if (tm == null) {
                promise.resolve(WritableNativeArray())
                return
            }
            val cells: List<CellInfo> = tm.allCellInfo ?: emptyList()

            // Sort: registered first, then by descending signal strength
            val sorted = cells
                .mapNotNull { cell -> cellInfoToMap(cell)?.let { Triple(it, signalOf(cell), cell.isRegistered) } }
                .sortedWith(compareByDescending<Triple<WritableMap, Int, Boolean>> { it.third }.thenByDescending { it.second })
                .take(5)

            val result = WritableNativeArray()
            sorted.forEach { (map, _, _) -> result.pushMap(map) }
            promise.resolve(result)
        } catch (e: SecurityException) {
            promise.reject("PERMISSION_DENIED", e.message, e)
        } catch (e: Exception) {
            promise.reject("CELL_INFO_ERROR", e.message, e)
        }
    }

    private fun signalOf(cellInfo: CellInfo): Int = when (cellInfo) {
        is CellInfoLte -> cellInfo.cellSignalStrength.rsrp
        is CellInfoGsm -> cellInfo.cellSignalStrength.dbm
        is CellInfoWcdma -> cellInfo.cellSignalStrength.dbm
        is CellInfoCdma -> cellInfo.cellSignalStrength.dbm
        else -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && cellInfo is CellInfoNr)
            (cellInfo.cellSignalStrength as CellSignalStrengthNr).ssRsrp
        else Int.MIN_VALUE
    }

    private fun cellInfoToMap(cellInfo: CellInfo): WritableMap? {
        val map = WritableNativeMap()
        val MAX = Int.MAX_VALUE

        when (cellInfo) {
            is CellInfoLte -> {
                val id = cellInfo.cellIdentity
                val ss = cellInfo.cellSignalStrength
                map.putString("radio", "lte")
                map.putInt("cellId", id.ci.takeIf { it != MAX } ?: -1)
                map.putInt("tac", id.tac.takeIf { it != MAX } ?: -1)
                map.putInt("areaCode", id.tac.takeIf { it != MAX } ?: -1)
                map.putNull("lac")
                map.putInt("pci", id.pci.takeIf { it != MAX } ?: -1)
                map.putString("mcc", id.mccString ?: "")
                map.putString("mnc", id.mncString ?: "")
                map.putBoolean("isRegistered", cellInfo.isRegistered)
                map.putInt("signal", ss.rsrp)
                map.putString("operatorName", operatorName(id))
            }
            is CellInfoGsm -> {
                val id = cellInfo.cellIdentity
                val ss = cellInfo.cellSignalStrength
                map.putString("radio", "gsm")
                map.putInt("cellId", id.cid.takeIf { it != MAX } ?: -1)
                map.putInt("lac", id.lac.takeIf { it != MAX } ?: -1)
                map.putInt("areaCode", id.lac.takeIf { it != MAX } ?: -1)
                map.putNull("tac")
                map.putInt("pci", -1)
                map.putString("mcc", id.mccString ?: "")
                map.putString("mnc", id.mncString ?: "")
                map.putBoolean("isRegistered", cellInfo.isRegistered)
                map.putInt("signal", ss.dbm)
                map.putString("operatorName", operatorName(id))
            }
            is CellInfoWcdma -> {
                val id = cellInfo.cellIdentity
                val ss = cellInfo.cellSignalStrength
                map.putString("radio", "wcdma")
                map.putInt("cellId", id.cid.takeIf { it != MAX } ?: -1)
                map.putInt("lac", id.lac.takeIf { it != MAX } ?: -1)
                map.putInt("areaCode", id.lac.takeIf { it != MAX } ?: -1)
                map.putNull("tac")
                map.putInt("pci", id.psc.takeIf { it != MAX } ?: -1)
                map.putString("mcc", id.mccString ?: "")
                map.putString("mnc", id.mncString ?: "")
                map.putBoolean("isRegistered", cellInfo.isRegistered)
                map.putInt("signal", ss.dbm)
                map.putString("operatorName", operatorName(id))
            }
            is CellInfoCdma -> {
                val id = cellInfo.cellIdentity
                val ss = cellInfo.cellSignalStrength
                map.putString("radio", "cdma")
                map.putInt("cellId", id.basestationId.takeIf { it != MAX } ?: -1)
                map.putNull("lac")
                map.putNull("tac")
                map.putInt("areaCode", id.networkId.takeIf { it != MAX } ?: -1)
                map.putInt("pci", -1)
                map.putString("mcc", "")
                map.putString("mnc", "")
                map.putBoolean("isRegistered", cellInfo.isRegistered)
                map.putInt("signal", ss.dbm)
                map.putString("operatorName", "")
            }
            else -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && cellInfo is CellInfoNr) {
                    val id = cellInfo.cellIdentity as CellIdentityNr
                    val ss = cellInfo.cellSignalStrength as CellSignalStrengthNr
                    map.putString("radio", "nr")
                    // NCI is 36-bit; use lower 32 bits for JS int compatibility
                    map.putInt("cellId", (id.nci and 0xFFFFFFFFL).toInt())
                    map.putInt("tac", id.tac.takeIf { it != MAX } ?: -1)
                    map.putInt("areaCode", id.tac.takeIf { it != MAX } ?: -1)
                    map.putNull("lac")
                    map.putInt("pci", id.pci.takeIf { it != MAX } ?: -1)
                    map.putString("mcc", id.mccString ?: "")
                    map.putString("mnc", id.mncString ?: "")
                    map.putBoolean("isRegistered", cellInfo.isRegistered)
                    map.putInt("signal", ss.ssRsrp)
                    map.putString("operatorName", id.operatorAlphaLong?.toString() ?: "")
                } else {
                    return null
                }
            }
        }
        return map
    }

    private fun operatorName(id: CellIdentity): String {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
            id.operatorAlphaLong?.toString() ?: ""
        else ""
    }
}
