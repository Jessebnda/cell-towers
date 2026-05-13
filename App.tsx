import * as Cellular from 'expo-cellular';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { getAllNativeCellTowerInfo } from './src/native/cellTower';
import { lookupAllCellTowers } from './src/services/openCellId';
import type { CellTowerLookupResult, TowerWithLookup } from './src/types/cellTower';

type AppState = {
  cellularGeneration: Cellular.CellularGeneration | null;
  carrierName: string | null;
  mobileCountryCode: string | null;
  mobileNetworkCode: string | null;
  towers: TowerWithLookup[];
  error: string | null;
  loading: boolean;
};

const initialState: AppState = {
  cellularGeneration: null,
  carrierName: null,
  mobileCountryCode: null,
  mobileNetworkCode: null,
  towers: [],
  error: null,
  loading: true,
};

async function requestLocationPermission(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION, {
      title: 'Permiso de ubicación',
      message: 'La app necesita acceso a la ubicación para detectar torres vecinas.',
      buttonNeutral: 'Preguntar después',
      buttonNegative: 'Cancelar',
      buttonPositive: 'Permitir',
    });
  } catch {
    // If permission request fails, proceed anyway — getAllCellInfo may still return the registered cell
  }
}

function formatValue(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '' || value === -1) {
    return 'No disponible';
  }
  return String(value);
}

function getLookupStatusLabel(lookup: CellTowerLookupResult | null) {
  if (!lookup) return 'Sin consulta';
  if (lookup.error && !lookup.lat) return lookup.error;
  switch (lookup.status) {
    case 'ok':
      return 'Ubicación encontrada';
    case 'skipped':
      return 'Omitida (sin clave API)';
    case 'api_code_1':
      return 'Celda no encontrada';
    default:
      return lookup.status;
  }
}

export default function App() {
  const [state, setState] = useState(initialState);

  async function refresh() {
    console.log('[CellTower] refresh:start');
    setState((current) => ({ ...current, loading: true, error: null }));

    try {
      await requestLocationPermission();

      const [cellularGeneration, carrierName, mobileCountryCode, mobileNetworkCode, cells] =
        await Promise.all([
          Cellular.getCellularGenerationAsync().catch(() => null),
          Cellular.getCarrierNameAsync().catch(() => null),
          Cellular.getMobileCountryCodeAsync().catch(() => null),
          Cellular.getMobileNetworkCodeAsync().catch(() => null),
          getAllNativeCellTowerInfo(),
        ]);

      console.log('[CellTower] refresh:cells', cells);

      const towers = await lookupAllCellTowers(cells);

      console.log('[CellTower] refresh:towers', towers);

      setState({
        cellularGeneration: cellularGeneration ?? null,
        carrierName,
        mobileCountryCode,
        mobileNetworkCode,
        towers,
        error: null,
        loading: false,
      });
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: error instanceof Error ? error.message : 'No se pudo leer la red celular.',
      }));
      console.log('[CellTower] refresh:error', error);
    }
  }

  useEffect(() => {
    console.log('[CellTower] app:mounted');
    void refresh();
  }, []);

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.glowOne} />
      <View style={styles.glowTwo} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.kicker}>Cell Tower Detector</Text>
          <Text style={styles.title}>Torres celulares cercanas</Text>
          <Text style={styles.subtitle}>
            Detecta hasta 5 torres visibles ordenadas por intensidad de señal. La torre registrada
            es la conexión activa. Las vecinas son detectadas por el radio del dispositivo.
          </Text>
        </View>

        <Pressable style={styles.button} onPress={refresh}>
          {state.loading ? (
            <ActivityIndicator color="#08111f" />
          ) : (
            <Text style={styles.buttonText}>Actualizar datos</Text>
          )}
        </Pressable>

        {state.error ? <Text style={styles.error}>{state.error}</Text> : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Resumen de red</Text>
          <Row label="Generación" value={formatValue(state.cellularGeneration)} />
          <Row label="Operador" value={formatValue(state.carrierName)} />
          <Row label="MCC" value={formatValue(state.mobileCountryCode)} />
          <Row label="MNC" value={formatValue(state.mobileNetworkCode)} />
          <Row
            label="Torres detectadas"
            value={state.loading ? '…' : String(state.towers.length)}
          />
        </View>

        {state.towers.length === 0 && !state.loading ? (
          <View style={styles.card}>
            <Text style={styles.emptyText}>
              No se detectaron torres. Verifica los permisos de ubicación y que el módulo nativo
              esté instalado.
            </Text>
          </View>
        ) : null}

        {state.towers.map((tower, index) => (
          <TowerCard key={`${tower.cell.cellId}-${index}`} tower={tower} index={index} />
        ))}
      </ScrollView>
    </View>
  );
}

function TowerCard({ tower, index }: { tower: TowerWithLookup; index: number }) {
  const { cell, lookup } = tower;
  const isRegistered = cell.isRegistered;
  const title = isRegistered ? `Torre ${index + 1} · Registrada` : `Torre ${index + 1}`;
  const areaCode = cell.tac ?? cell.lac ?? cell.areaCode;

  return (
    <View style={[styles.card, isRegistered ? styles.cardRegistered : styles.cardNeighbor]}>
      <View style={styles.cardTitleRow}>
        <Text style={[styles.cardTitle, isRegistered && styles.cardTitleRegistered]}>{title}</Text>
        {isRegistered ? (
          <View style={styles.badgeRegistered}>
            <Text style={styles.badgeText}>ACTIVA</Text>
          </View>
        ) : null}
      </View>

      <Row label="Radio" value={formatValue(cell.radio?.toUpperCase())} />
      <Row label="LAC / TAC" value={formatValue(areaCode)} />
      <Row label="Cell ID" value={formatValue(cell.cellId)} />
      {cell.pci !== null && cell.pci >= 0 ? (
        <Row label="PCI" value={formatValue(cell.pci)} />
      ) : null}
      {cell.signal !== null ? (
        <Row label="Señal" value={`${cell.signal} dBm`} />
      ) : null}
      {cell.operatorName ? (
        <Row label="Operador" value={cell.operatorName} />
      ) : null}

      {lookup ? (
        <>
          <View style={styles.divider} />
          <Text style={styles.sectionLabel}>OpenCellID</Text>
          <Row label="Estado" value={getLookupStatusLabel(lookup)} />
          {lookup.lat != null ? <Row label="Latitud" value={String(lookup.lat)} /> : null}
          {lookup.lon != null ? <Row label="Longitud" value={String(lookup.lon)} /> : null}
          {lookup.accuracy != null ? (
            <Row label="Precisión" value={`${lookup.accuracy} m`} />
          ) : null}
          {lookup.error && lookup.lat != null ? (
            <Text style={styles.lookupError}>{lookup.error}</Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#07111f',
  },
  glowOne: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 260,
    backgroundColor: 'rgba(74, 222, 128, 0.18)',
  },
  glowTwo: {
    position: 'absolute',
    bottom: 180,
    left: -100,
    width: 220,
    height: 220,
    borderRadius: 220,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  content: {
    padding: 24,
    paddingTop: 64,
    paddingBottom: 48,
    gap: 16,
  },
  hero: {
    gap: 10,
  },
  kicker: {
    color: '#7dd3fc',
    textTransform: 'uppercase',
    letterSpacing: 2,
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    color: '#f8fafc',
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
  },
  subtitle: {
    color: '#cbd5e1',
    fontSize: 14,
    lineHeight: 21,
  },
  button: {
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  buttonText: {
    color: '#08111f',
    fontSize: 16,
    fontWeight: '800',
  },
  error: {
    color: '#fca5a5',
    backgroundColor: 'rgba(127, 29, 29, 0.35)',
    borderRadius: 14,
    padding: 14,
    lineHeight: 20,
  },
  emptyText: {
    color: '#94a3b8',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.16)',
    gap: 12,
  },
  cardRegistered: {
    borderColor: 'rgba(74, 222, 128, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
  },
  cardNeighbor: {
    borderColor: 'rgba(56, 189, 248, 0.22)',
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 17,
    fontWeight: '800',
    flex: 1,
  },
  cardTitleRegistered: {
    color: '#4ade80',
  },
  badgeRegistered: {
    backgroundColor: 'rgba(74, 222, 128, 0.18)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    color: '#4ade80',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    marginVertical: 2,
  },
  sectionLabel: {
    color: '#7dd3fc',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  lookupError: {
    color: '#fecaca',
    backgroundColor: 'rgba(127, 29, 29, 0.24)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    color: '#94a3b8',
    fontSize: 14,
  },
  rowValue: {
    flex: 1,
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'right',
  },
});
