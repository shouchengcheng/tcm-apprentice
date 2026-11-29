import { useState } from 'react';
import { GameProvider } from './context/GameContext';
import { useGame, type NavTabKey } from './context/useGame';
import { getGlobalRankMeta } from './engine/skills';
import { ClinicView } from './views/ClinicView';
import { CompendiumView } from './views/CompendiumView';
import { HomeView } from './views/HomeView';
import { PracticeModal } from './views/PracticeModal';
import { SaveManageModal } from './views/SaveManageModal';
import { ShopSkillsView } from './views/ShopSkillsView';
import { TracksView } from './views/TracksView';

function AppShell() {
  const {
    save,
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    dueReviewCount,
    toast,
  } = useGame();

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const rankMeta = getGlobalRankMeta(save.player.globalRank);

  const navItems: {
    key: NavTabKey;
    char: string;
    label: string;
    mobileLabel: string;
    badge?: number;
  }[] = [
    {
      key: 'home',
      char: '堂',
      label: '医馆大堂',
      mobileLabel: '大堂',
      badge: dueReviewCount > 0 ? dueReviewCount : undefined,
    },
    { key: 'tracks', char: '脉', label: '杏林分科馆', mobileLabel: '分科' },
    { key: 'clinic', char: '诊', label: '坐堂问诊', mobileLabel: '问诊' },
    { key: 'shop', char: '宝', label: '百宝阁', mobileLabel: '百宝' },
    { key: 'compendium', char: '卷', label: '万卷图鉴', mobileLabel: '图鉴' },
  ];

  return (
    <div className="app-shell">
      {/* Sticky Responsive Woodblock Header */}
      <header className="top-header">
        <div className="top-header-inner">
          <div className="header-top-bar">
            <div className="brand-group">
              <div className="seal-stamp" aria-hidden="true">
                {rankMeta.sealText}
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="brand-title">杏林学徒 · TCM Apprentice</div>
                <div className="brand-subtitle">
                  明理 · 辨药 · 审穴 · 临证多科合参录
                </div>
              </div>
            </div>

            {/* Mobile Quick Action Buttons */}
            <div className="header-actions-mobile">
              <button
                type="button"
                className="btn btn-sm"
                onClick={toggleTheme}
                aria-label="切换日夜主题"
              >
                {theme === 'xuan' ? '夜读' : '宣纸'}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-indigo"
                onClick={() => setSaveModalOpen(true)}
              >
                度牒
              </button>
            </div>
          </div>

          <div className="header-right-cluster">
            <div className="status-strip">
              <span className="stat-chip stat-chip-rank" title="总医阶与历练值">
                <span>医阶</span>
                <strong>{rankMeta.title}</strong>
                <span className="stat-exp-inline">({save.player.globalExp} EXP)</span>
              </span>
              <span className="stat-chip stat-chip-gold" title="医馆铜钱">
                <span>铜钱</span>
                <strong>{save.player.gold}</strong>
              </span>
              <span className="stat-chip" title="连续晨课打卡天数">
                <span>连签</span>
                <strong>{save.player.streakDays}日</strong>
              </span>
            </div>

            {/* Desktop Action Buttons */}
            <div className="header-actions header-actions-desktop">
              <button
                id="btn-theme-toggle"
                type="button"
                className="btn btn-sm"
                onClick={toggleTheme}
                title="切换宣纸日间与书斋夜读主题"
              >
                {theme === 'xuan' ? '书斋夜读' : '宣纸日间'}
              </button>

              <button
                id="btn-open-save-modal"
                type="button"
                className="btn btn-sm btn-indigo"
                onClick={() => setSaveModalOpen(true)}
              >
                度牒存档
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Desktop Bookmark Navigation / Mobile Fixed Bottom Tab Bar */}
      <nav className="nav-tabs" aria-label="医馆主导航">
        {navItems.map((item) => (
          <button
            key={item.key}
            id={`nav-tab-${item.key}`}
            type="button"
            className={`nav-tab-btn ${activeTab === item.key ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(item.key);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="nav-tab-char" aria-hidden="true">
              {item.char}
            </span>
            <span className="nav-label-desktop">{item.label}</span>
            <span className="nav-label-mobile">{item.mobileLabel}</span>
            {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
          </button>
        ))}
      </nav>

      {/* Main Content Stage */}
      <main className="main-stage">
        {activeTab === 'home' && <HomeView />}
        {activeTab === 'tracks' && <TracksView />}
        {activeTab === 'clinic' && <ClinicView />}
        {activeTab === 'shop' && <ShopSkillsView />}
        {activeTab === 'compendium' && <CompendiumView />}
      </main>

      {/* Active Mini-Game Sandbox Modal */}
      <PracticeModal />

      {/* Save / Load Archive Modal */}
      <SaveManageModal open={saveModalOpen} onClose={() => setSaveModalOpen(false)} />

      {/* Toast Feedback */}
      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <span className="seal-stamp seal-stamp-sm">印</span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <AppShell />
    </GameProvider>
  );
}
