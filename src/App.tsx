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

  const navItems: { key: NavTabKey; label: string; badge?: number }[] = [
    { key: 'home', label: '医馆大堂', badge: dueReviewCount > 0 ? dueReviewCount : undefined },
    { key: 'tracks', label: '杏林分科馆' },
    { key: 'clinic', label: '坐堂问诊' },
    { key: 'shop', label: '百宝阁' },
    { key: 'compendium', label: '万卷图鉴' },
  ];

  return (
    <div className="app-shell">
      {/* Sticky Woodblock Header */}
      <header className="top-header">
        <div className="top-header-inner">
          <div className="brand-group">
            <div className="seal-stamp" aria-hidden="true">
              {rankMeta.sealText}
            </div>
            <div>
              <div className="brand-title">杏林学徒 · TCM Apprentice</div>
              <div className="brand-subtitle">
                明理 · 辨药 · 审穴 · 临证多科合参录
              </div>
            </div>
          </div>

          <div className="status-strip">
            <span className="stat-chip stat-chip-rank" title="总医阶与历练值">
              医阶：<strong>{rankMeta.title}</strong> ({save.player.globalExp} EXP)
            </span>
            <span className="stat-chip stat-chip-gold" title="医馆铜钱">
              铜钱：<strong>{save.player.gold}</strong>
            </span>
            <span className="stat-chip" title="连续晨课打卡天数">
              连签：<strong>{save.player.streakDays} 日</strong>
            </span>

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
      </header>

      {/* Bookmark Navigation */}
      <nav className="nav-tabs" aria-label="医馆主导航">
        {navItems.map((item) => (
          <button
            key={item.key}
            id={`nav-tab-${item.key}`}
            type="button"
            className={`nav-tab-btn ${activeTab === item.key ? 'active' : ''}`}
            onClick={() => setActiveTab(item.key)}
          >
            <span>{item.label}</span>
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
