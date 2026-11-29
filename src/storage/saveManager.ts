import type { SaveDataV3 } from '../types/save';
import { createInitialSaveData, migrateAndValidateSave } from './migration';

export const SAVE_STORAGE_KEY_V3 = 'tcm_apprentice_save_v3';
export const LEGACY_SAVE_STORAGE_KEYS = [
  'tcm_apprentice_save_v2',
  'tcm_apprentice_save_v1',
] as const;

const THEME_STORAGE_KEY = 'tcm_apprentice_theme_v1';

export type ThemeMode = 'xuan' | 'night';

/**
 * Loads SaveDataV3 from `tcm_apprentice_save_v3`.
 * If `v3` does not exist yet in LocalStorage, automatically inspects legacy keys
 * (`tcm_apprentice_save_v2`, `tcm_apprentice_save_v1`), migrates the data into `v3`,
 * and persists it so returning players seamlessly keep all progress.
 */
export function loadSaveFromStorage(nowMs: number = Date.now()): SaveDataV3 {
  try {
    const rawV3 = window.localStorage.getItem(SAVE_STORAGE_KEY_V3);
    if (rawV3) {
      return migrateAndValidateSave(JSON.parse(rawV3), nowMs);
    }

    for (const legacyKey of LEGACY_SAVE_STORAGE_KEYS) {
      const rawLegacy = window.localStorage.getItem(legacyKey);
      if (rawLegacy) {
        const migrated = migrateAndValidateSave(JSON.parse(rawLegacy), nowMs);
        persistSaveToStorage(migrated);
        return migrated;
      }
    }

    const initial = createInitialSaveData(nowMs);
    persistSaveToStorage(initial);
    return initial;
  } catch (err) {
    console.warn('[tcm-apprentice] 存档读取异常，已回退至初始度牒:', err);
    const fallback = createInitialSaveData(nowMs);
    persistSaveToStorage(fallback);
    return fallback;
  }
}

export function persistSaveToStorage(save: SaveDataV3): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY_V3, JSON.stringify(save));
  } catch (err) {
    console.error('[tcm-apprentice] 本地存储写入失败:', err);
  }
}

export function resetSaveInStorage(nowMs: number = Date.now()): SaveDataV3 {
  const fresh = createInitialSaveData(nowMs);
  persistSaveToStorage(fresh);
  return fresh;
}

export function loadThemeFromStorage(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'night' ? 'night' : 'xuan';
  } catch {
    return 'xuan';
  }
}

export function persistThemeToStorage(theme: ThemeMode): void {
  try {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'night' ? '#161b22' : '#f7f3eb');
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors in restricted privacy modes
  }
}
