export type CellRadioType = 'gsm' | 'wcdma' | 'lte' | 'nr' | 'cdma' | 'unknown';

export type NativeCellTowerInfo = {
  mcc: string | null;
  mnc: string | null;
  lac: number | null;
  tac: number | null;
  areaCode: number | null;
  cellId: number | null;
  pci: number | null;
  radio: CellRadioType;
  operatorName: string | null;
  isRegistered: boolean;
  signal: number | null;
};

export type CellTowerLookupResult = {
  status: string;
  lat?: number;
  lon?: number;
  accuracy?: number;
  source?: string;
  error?: string;
  code?: number;
};

export type TowerWithLookup = {
  cell: NativeCellTowerInfo;
  lookup: CellTowerLookupResult | null;
};
