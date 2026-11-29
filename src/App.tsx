import { useState } from 'react';
import { GameProvider } from './context/GameContext';
import { useGame, type NavTabKey } from './context/useGame';
import { getGlobalRankMeta } from './engine/skills';
import { AuditGameView } from './views/AuditGameView';
import { ClinicView } from './views/ClinicView';
import { CompendiumView } from './views/CompendiumView';
import { DailyShareModal } from './views/DailyShareModal';
import { HomeView } from './views/HomeView';
import { PracticeModal } from './views/PracticeModal';
import { RoguelikeView } from './views/RoguelikeView';
import { SaveManageModal } from './views/SaveManageModal';
import { ShopSkillsView } from './views/ShopSkillsView';
import { SuspensionOverlay } from './views/SuspensionOverlay';
import { TracksView } from './views/TracksView';

function AppShell() {
  const {
    save,
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    archiveSubTab,
    setArchiveSubTab,
    dueReviewCount,
    toast,
    shareModalOpen,
    openShareModal,
    closeShareModal,
    timeSnapshot,
    timeIntegrity,
    resyncTime,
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
    { key: 'tracks', char: '脉', label: '杏林分科', mobileLabel: '分科' },
    { key: 'audit', char: '审', label: '极速审方', mobileLabel: '审方' },
    { key: 'roguelike', char: '牌', label: '游方卡牌', mobileLabel: '游方' },
    { key: 'clinic', char: '诊', label: '坐堂问诊', mobileLabel: '问诊' },
    { key: 'archive', char: '卷', label: '图鉴百宝', mobileLabel: '典藏' },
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
                  打卡 · 辨药 · 审方 · 卡牌羁绊 · 医馆经营 · 多科问诊
                </div>
              </div>
            </div>

            {/* Mobile Quick Action Buttons */}
            <div className="header-actions-mobile">
              <button
                id="btn-share-mobile"
                type="button"
                className="btn btn-sm"
                onClick={openShareModal}
                aria-label="每日分享与同行交流"
              >
                分享
              </button>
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
              <span
                className="stat-chip"
                title="悬壶声誉（归零将触发太医署封馆整顿）"
                style={{
                  color:
                    save.governance.reputation <= 30
                      ? 'var(--danger)'
                      : save.governance.reputation <= 60
                        ? 'var(--amber-gold)'
                        : undefined,
                }}
              >
                <span>声誉</span>
                <strong>{save.governance.reputation}</strong>
              </span>
              {save.governance.probationWarning && (
                <span className="tag tag-danger" title="考绩留察警告：请及时温习，再犯重大误治将触发降级">
                  留察
                </span>
              )}
              <span className="stat-chip" title="连续晨课打卡天数">
                <span>连签</span>
                <strong>{save.player.streakDays}日</strong>
              </span>
              <button
                type="button"
                className="stat-chip"
                onClick={() => void resyncTime()}
                title={
                  timeSnapshot.status === 'synced'
                    ? `公共 NTP 授时已同步（来源：${timeSnapshot.source}），点击手动重新校时`
                    : timeIntegrity.reason ?? '点击重新连接公共 NTP 服务器校时'
                }
                style={{
                  cursor: 'pointer',
                  color:
                    timeSnapshot.status === 'offline' || timeIntegrity.rollbackDetected
                      ? 'var(--danger)'
                      : timeIntegrity.localClockSkewDetected || timeSnapshot.status === 'syncing'
                        ? 'var(--amber-gold)'
                        : 'var(--jade-green)',
                }}
              >
                <span>
                  {timeSnapshot.status === 'synced'
                    ? timeIntegrity.rollbackDetected
                      ? '时序异常'
                      : timeIntegrity.localClockSkewDetected
                        ? 'NTP已纠偏'
                        : 'NTP授时'
                    : timeSnapshot.status === 'syncing'
                      ? '校时中'
                      : '离线待校时'}
                </span>
              </button>
            </div>

            {/* Desktop Action Buttons */}
            <div className="header-actions header-actions-desktop">
              <button
                id="btn-open-share-modal"
                type="button"
                className="btn btn-sm"
                onClick={openShareModal}
                title="查看今日中医日签、快速分享游戏地址及同行微信交流"
              >
                每日分享
              </button>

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

      {/* Desktop Bookmark Navigation / Mobile Fixed 6-Column Bottom Tab Bar */}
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
        {activeTab === 'audit' && <AuditGameView />}
        {activeTab === 'roguelike' && <RoguelikeView />}
        {activeTab === 'clinic' && <ClinicView />}
        {activeTab === 'archive' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              <button
                id="btn-subtab-compendium"
                type="button"
                className={`btn btn-sm ${archiveSubTab === 'compendium' ? 'btn-primary' : ''}`}
                onClick={() => setArchiveSubTab('compendium')}
              >
                万卷藏书 · 全科图鉴
              </button>
              <button
                id="btn-subtab-shop"
                type="button"
                className={`btn btn-sm ${archiveSubTab === 'shop' ? 'btn-primary' : ''}`}
                onClick={() => setArchiveSubTab('shop')}
              >
                杏林百宝阁 · 秘技与拜师
              </button>
            </div>
            {archiveSubTab === 'compendium' ? <CompendiumView /> : <ShopSkillsView />}
          </div>
        )}
      </main>

      {/* Open Source & Knowledge Data License Footer */}
      <footer
        style={{
          marginTop: '2rem',
          paddingTop: '0.85rem',
          borderTop: '1px solid var(--border-hairline)',
          fontSize: '0.76rem',
          color: 'var(--text-muted)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '0.4rem',
        }}
      >
        <span>《杏林学徒》(tcm-apprentice) · Schema v{save.version}</span>
        <span>源码协议：MIT License ｜ 静态教材题库数据：CC BY-NC-SA 4.0</span>
      </footer>

      {/* Active Mini-Game Sandbox Modal */}
      <PracticeModal />

      {/* Save / Load Archive Modal */}
      <SaveManageModal open={saveModalOpen} onClose={() => setSaveModalOpen(false)} />

      {/* Daily Wisdom Share & Peer WeChat Exchange Modal */}
      <DailyShareModal open={shareModalOpen} onClose={closeShareModal} />

      {/* Clinic Suspension (Game Over) & 5-Question Revival Exam Overlay */}
      <SuspensionOverlay />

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
