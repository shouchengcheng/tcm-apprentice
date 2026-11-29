import { useState, type ChangeEvent } from 'react';
import { useGame } from '../context/useGame';
import {
  exportSaveToBase64,
  exportSaveToJson,
  getDefaultSaveFilename,
} from '../storage/archiveCodec';

interface SaveManageModalProps {
  open: boolean;
  onClose: () => void;
}

export function SaveManageModal({ open, onClose }: SaveManageModalProps) {
  const { save, importSaveText, resetAllProgress, notify } = useGame();
  const [exportFormat, setExportFormat] = useState<'base64' | 'json'>('base64');
  const [importInput, setImportInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const exportedText =
    exportFormat === 'base64' ? exportSaveToBase64(save) : exportSaveToJson(save);
  const defaultFilename = getDefaultSaveFilename();

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportedText);
      notify(
        exportFormat === 'base64'
          ? '已复制 Base64 度牒口令（TCM_SAVE_V3）至剪贴板！'
          : '已复制 v3.0.0 标准 JSON 存档至剪贴板！'
      );
    } catch {
      notify('浏览器剪贴板受限，请手动全选文本框复制。');
    }
  };

  const handleDownloadJsonFile = () => {
    const json = exportSaveToJson(save);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultFilename;
    a.click();
    URL.revokeObjectURL(url);
    notify(`已导出本地存档文件 ${defaultFilename}！`);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportInput(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    try {
      setErrorMsg(null);
      importSaveText(importInput);
      setImportInput('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导入失败，请检查存档格式。');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="save-modal-title">
      <div className="modal-sheet">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid var(--border-hairline)',
            paddingBottom: '0.75rem',
            gap: '0.5rem',
          }}
        >
          <div>
            <h2 id="save-modal-title" style={{ fontSize: '1.2rem' }}>
              杏林度牒 · 存档导入导出 (Schema v{save.version})
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              本地存储键名 <code>tcm_apprentice_save_v3</code>；完美向下兼容旧版 v2.0 存档自动迁移
            </p>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>

        {/* Export Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <strong style={{ fontFamily: 'var(--font-serif)' }}>一、导出当前度牒存档</strong>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                className={`btn btn-sm ${exportFormat === 'base64' ? 'btn-indigo' : ''}`}
                onClick={() => setExportFormat('base64')}
              >
                Base64 密文口令
              </button>
              <button
                type="button"
                className={`btn btn-sm ${exportFormat === 'json' ? 'btn-indigo' : ''}`}
                onClick={() => setExportFormat('json')}
              >
                v3.0 标准 JSON
              </button>
            </div>
          </div>

          <textarea
            readOnly
            aria-label="导出存档内容"
            className="code-textarea"
            value={exportedText}
            onFocus={(e) => e.currentTarget.select()}
          />

          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <button
              id="btn-copy-save"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleCopyExport}
            >
              一键复制上方文本
            </button>
            <button
              id="btn-download-save-json"
              type="button"
              className="btn btn-sm"
              onClick={handleDownloadJsonFile}
            >
              下载 {defaultFilename}
            </button>
          </div>
        </div>

        {/* Import Section */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid var(--border-hairline)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <strong style={{ fontFamily: 'var(--font-serif)' }}>
              二、导入恢复存档（兼容 v3.0 / v2.0 JSON 及 Base64 口令）
            </strong>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              读取本地 .json 文件
              <input
                type="file"
                accept=".json,application/json,text/plain"
                style={{ display: 'none' }}
                onChange={handleFileUpload}
              />
            </label>
          </div>

          <textarea
            id="textarea-import-save"
            placeholder="在此粘贴 TCM_SAVE_V3:... / TCM_SAVE_V2:... 口令或完整 JSON 内容"
            className="code-textarea"
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
          />

          {errorMsg && <div className="callout-box callout-danger">{errorMsg}</div>}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              id="btn-confirm-import-save"
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!importInput.trim()}
              onClick={handleConfirmImport}
            >
              校验并迁移导入存档
            </button>

            {!confirmReset ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={{ color: 'var(--danger)' }}
                onClick={() => setConfirmReset(true)}
              >
                焚毁重置本地进度…
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--danger)' }}>确认清空所有进度？</span>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    resetAllProgress();
                    setConfirmReset(false);
                    onClose();
                  }}
                >
                  确认重置
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setConfirmReset(false)}
                >
                  取消
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
