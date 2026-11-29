import type { SaveDataV3 } from '../types/save';
import { getTodayDateStr } from './dateUtils';
import { migrateAndValidateSave } from './migration';

export const BASE64_PREFIX_V3 = 'TCM_SAVE_V3:';
export const BASE64_PREFIX_V2 = 'TCM_SAVE_V2:';

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function getDefaultSaveFilename(now: Date = new Date()): string {
  const compactDate = getTodayDateStr(now).replace(/-/g, '');
  return `tcm-apprentice-save-${compactDate}.json`;
}

export function exportSaveToJson(save: SaveDataV3): string {
  return JSON.stringify(save, null, 2);
}

export function exportSaveToBase64(save: SaveDataV3): string {
  const compactJson = JSON.stringify(save);
  return `${BASE64_PREFIX_V3}${utf8ToBase64(compactJson)}`;
}

/**
 * Parses and migrates imported save text.
 * Supports:
 * - v3 Base64 (`TCM_SAVE_V3:...`)
 * - v2 Base64 (`TCM_SAVE_V2:...`)
 * - Raw Base64 JSON
 * - Plain JSON (`v1.x`, `v2.0.0`, `v3.0.0`)
 */
export function parseImportedSave(input: string, nowMs: number = Date.now()): SaveDataV3 {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('导入内容为空，请粘贴有效的 JSON 或 Base64 度牒密文。');
  }

  let jsonText = trimmed;
  if (trimmed.startsWith(BASE64_PREFIX_V3)) {
    try {
      jsonText = base64ToUtf8(trimmed.slice(BASE64_PREFIX_V3.length));
    } catch {
      throw new Error('v3 Base64 度牒密文损坏或粘贴不完整，请核对后重试。');
    }
  } else if (trimmed.startsWith(BASE64_PREFIX_V2)) {
    try {
      jsonText = base64ToUtf8(trimmed.slice(BASE64_PREFIX_V2.length));
    } catch {
      throw new Error('v2 Base64 度牒密文损坏或粘贴不完整，请核对后重试。');
    }
  } else if (!trimmed.startsWith('{')) {
    try {
      jsonText = base64ToUtf8(trimmed);
    } catch {
      throw new Error('无法识别的存档字符串：既非合法 JSON，亦非合法 Base64 编码。');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('JSON 解析失败，请确认存档内容完整无截断。');
  }

  const record = parsed as Record<string, unknown>;
  if (!record.player && !record.tracks && !record.version) {
    throw new Error('该 JSON 不包含《杏林学徒》存档关键字段（version / player / tracks）。');
  }

  return migrateAndValidateSave(parsed, nowMs);
}
