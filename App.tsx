import * as Cellular from 'expo-cellular';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { getNativeCellTowerInfo } from './src/native/cellTower';
import { lookupCellTower } from './src/services/openCellId';
import type { CellTowerLookupResult, NativeCellTowerInfo } from './src/types/cellTower';

type AppState = {
  cellularGeneration: Cellular.CellularGeneration | null;
  carrierName: string | null;
  mobileCountryCode: string | null;
  mobileNetworkCode: string | null;
  nativeCell: NativeCellTowerInfo | null;
  lookup: CellTowerLookupResult | null;
  error: string | null;
  loading: boolean;
};

const initialState: AppState = {
  cellularGeneration: null,
  carrierName: null,
  mobileCountryCode: null,
  mobileNetworkCode: null,
  nativeCell: null,
  lookup: null,
  error: null,
  loading: true,
};

function formatValue(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') {
    return 'No disponible';
  }

  return String(value);
}

function getLookupStatusLabel(lookup: CellTowerLookupResult | null) {
  if (!lookup) {
    return 'Sin consulta';
  }

  if (lookup.error) {
    return lookup.error;
  }

  switch (lookup.status) {
    case 'ok':
      return 'Ubicación encontrada';
    case 'skipped':
      return 'Consulta omitida';
    case 'api_code_1':
      return 'Celda no encontrada en OpenCellID';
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
      const [cellularGeneration, carrierName, mobileCountryCode, mobileNetworkCode, nativeCell] =
        await Promise.all([
          Cellular.getCellularGenerationAsync().catch(() => null),
          Cellular.getCarrierNameAsync().catch(() => null),
          Cellular.getMobileCountryCodeAsync().catch(() => null),
          Cellular.getMobileNetworkCodeAsync().catch(() => null),
          getNativeCellTowerInfo(),
        ]);

      console.log('[CellTower] refresh:cellular', {
        cellularGeneration,
        carrierName,
        mobileCountryCode,
        mobileNetworkCode,
      });
      console.log('[CellTower] refresh:nativeCell', nativeCell);

      const lookup = await lookupCellTower(nativeCell);

      console.log('[CellTower] refresh:lookup', lookup);

      setState({
        cellularGeneration: cellularGeneration ?? null,
        carrierName,
        mobileCountryCode,
        mobileNetworkCode,
        nativeCell,
        lookup,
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
          <Text style={styles.title}>Red móvil y torre actual</Text>
          <Text style={styles.subtitle}>
            Esta app corre en un build nativo Android. Expo Go no expone el identificador completo
            de la torre celular, así que aquí se usa un módulo nativo para leerlo y luego resolverlo
            con OpenCellID.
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
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Identidad de la torre</Text>
          <Row label="Radio" value={formatValue(state.nativeCell?.radio)} />
          <Row label="LAC / TAC" value={formatValue(state.nativeCell?.areaCode)} />
          <Row label="Cell ID" value={formatValue(state.nativeCell?.cellId)} />
          <Row label="PCI" value={formatValue(state.nativeCell?.pci)} />
          <Row label="Registrada" value={state.nativeCell?.isRegistered ? 'Sí' : 'No'} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>OpenCellID</Text>
          <Row label="Estado" value={getLookupStatusLabel(state.lookup)} />
          <Row label="Latitud" value={formatValue(state.lookup?.lat)} />
          <Row label="Longitud" value={formatValue(state.lookup?.lon)} />
          <Row label="Precisión" value={formatValue(state.lookup?.accuracy)} />
          {state.lookup?.error ? <Text style={styles.lookupError}>{state.lookup.error}</Text> : null}
          <Text style={styles.helper}>
            Si no hay clave configurada en EXPO_PUBLIC_OPENCELLID_KEY, la consulta se omite.
          </Text>
        </View>
      </ScrollView>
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
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '800',
  },
  subtitle: {
    color: '#cbd5e1',
    fontSize: 15,
    lineHeight: 22,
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
  lookupError: {
    color: '#fecaca',
    backgroundColor: 'rgba(127, 29, 29, 0.24)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.16)',
    gap: 12,
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '800',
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
  helper: {
    color: '#94a3b8',
    fontSize: 12,
    lineHeight: 18,
    paddingTop: 4,
  },
});
