import type { CellTowerLookupResult, NativeCellTowerInfo, TowerWithLookup } from '../types/cellTower';

const DEFAULT_ENDPOINT = 'https://opencellid.org/cell/get';

function getLookupEndpoint() {
  return process.env.EXPO_PUBLIC_OPENCELLID_ENDPOINT ?? DEFAULT_ENDPOINT;
}

function getLookupKey() {
  return process.env.EXPO_PUBLIC_OPENCELLID_KEY ?? '';
}

export async function lookupCellTower(
  cellInfo: NativeCellTowerInfo | null,
): Promise<CellTowerLookupResult | null> {
  console.log('[CellTower][OpenCellID] lookup:start', cellInfo);

  if (!cellInfo?.mcc || !cellInfo?.mnc || !cellInfo?.cellId) {
    console.log('[CellTower][OpenCellID] lookup:skip:missing-cell-data');
    return null;
  }

  const areaCode = cellInfo.tac ?? cellInfo.lac ?? cellInfo.areaCode;

  if (areaCode === null || areaCode === undefined) {
    console.log('[CellTower][OpenCellID] lookup:skip:missing-area-code');
    return null;
  }

  const lookupKey = getLookupKey();

  if (!lookupKey) {
    console.log('[CellTower][OpenCellID] lookup:skip:missing-key');
    return {
      status: 'skipped',
      error: 'Falta EXPO_PUBLIC_OPENCELLID_KEY',
    };
  }

  const url = new URL(getLookupEndpoint());
  url.searchParams.set('key', lookupKey);
  url.searchParams.set('mcc', cellInfo.mcc);
  url.searchParams.set('mnc', cellInfo.mnc);
  url.searchParams.set('cellid', String(cellInfo.cellId));
  url.searchParams.set('format', 'json');
  url.searchParams.set('lac', String(areaCode));

  if (cellInfo.radio && cellInfo.radio !== 'unknown') {
    url.searchParams.set('radio', cellInfo.radio);
  }

  console.log('[CellTower][OpenCellID] lookup:request', {
    endpoint: getLookupEndpoint(),
    keyPresent: Boolean(lookupKey),
    params: {
      mcc: cellInfo.mcc,
      mnc: cellInfo.mnc,
      cellid: String(cellInfo.cellId),
      lac: String(areaCode),
      radio: cellInfo.radio,
      format: 'json',
    },
  });

  const response = await fetch(url.toString());
  const payload = (await response.json()) as Partial<CellTowerLookupResult>;

  console.log('[CellTower][OpenCellID] lookup:response', {
    ok: response.ok,
    status: response.status,
    payload,
  });

  if (!response.ok) {
    return {
      status: `http_${response.status}`,
      error: payload.error ?? 'OpenCellID devolvió un error.',
    };
  }

  if (payload.error) {
    return {
      status: payload.code ? `api_code_${payload.code}` : 'api_error',
      error: payload.error,
      source: payload.source,
      lat: payload.lat,
      lon: payload.lon,
      accuracy: payload.accuracy,
    };
  }

  return {
    status: payload.status ?? 'ok',
    lat: payload.lat,
    lon: payload.lon,
    accuracy: payload.accuracy,
    source: payload.source,
    error: payload.error,
  };
}

export async function lookupAllCellTowers(
  cells: NativeCellTowerInfo[],
): Promise<TowerWithLookup[]> {
  console.log('[CellTower][OpenCellID] lookupAll:start', cells.length);

  const results = await Promise.allSettled(cells.map((cell) => lookupCellTower(cell)));

  return cells.map((cell, i) => ({
    cell,
    lookup: results[i].status === 'fulfilled' ? results[i].value : null,
  }));
}
