import type { SaveDataV2 } from '../types/save';
import { createInitialSaveData, migrateAndValidateSave } from './migration';

const SAVE_STORAGE_KEY = 'tcm_apprentice_save_v2';
const THEME_STORAGE_KEY = 'tcm_apprentice_theme_v1';

export type ThemeMode = 'xuan' | 'night';

export function loadSaveFromStorage(): SaveDataV2 {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialSaveData();
      persistSaveToStorage(initial);
      return initial;
    }
    const parsed = JSON.parse(raw);
    return migrateAndValidateSave(parsed);
  } catch (err) {
    console.warn('[tcm-apprentice] 存档读取异常，已回退至初始度牒:', err);
    const fallback = createInitialSaveData();
    persistSaveToStorage(fallback);
    return fallback;
  }
}

export function persistSaveToStorage(save: SaveDataV2): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
  } catch (err) {
    console.error('[tcm-apprentice] 本地存储写入失败:', err);
  }
}

export function resetSaveInStorage(): SaveDataV2 {
  const fresh = createInitialSaveData();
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
