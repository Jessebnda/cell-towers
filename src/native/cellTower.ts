import { NativeModules, Platform } from 'react-native';

import type { NativeCellTowerInfo } from '../types/cellTower';

type NativeCellTowerModule = {
  getCurrentCellInfo: () => Promise<NativeCellTowerInfo | null>;
};

const { CellTowerModule } = NativeModules as {
  CellTowerModule?: NativeCellTowerModule;
};

export async function getNativeCellTowerInfo(): Promise<NativeCellTowerInfo | null> {
  console.log('[CellTower][Native] request:start', Platform.OS);

  if (Platform.OS !== 'android' || !CellTowerModule?.getCurrentCellInfo) {
    console.log('[CellTower][Native] request:skip:module-unavailable');
    return null;
  }

  try {
    const result = await CellTowerModule.getCurrentCellInfo();
    console.log('[CellTower][Native] request:result', result);
    return result;
  } catch (error) {
    console.log('[CellTower][Native] request:error', error);
    return null;
  }
}