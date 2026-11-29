import { useEffect, useState } from 'react';
import wechatQrImg from '../assets/wechat-exchange-qr.jpg';
import { useGame } from '../context/useGame';
import {
  buildShareCopyText,
  pickDailyShanghanQuote,
  pickNextRandomOffset,
  resolveShareableGameUrl,
} from '../engine/dailyShare';
import {
  pickDailyShanghan398Clause,
  pickRandomIndexOffset,
} from '../engine/libraryService';
import { loadShanghan398 } from '../storage/libraryLoader';
import type { ShanghanQuoteItem } from '../types/knowledge';
import type { ShanghanClause } from '../types/library';

interface DailyShareModalProps {
  open: boolean;
  onClose: () => void;
}

function fallbackCopyText(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function DailyShareModal({ open, onClose }: DailyShareModalProps) {
  const { todayStr, notify } = useGame();
  const [quoteOffset, setQuoteOffset] = useState(0);
  const [fullClauses, setFullClauses] = useState<ShanghanClause[] | null>(null);

  useEffect(() => {
    if (!open || fullClauses) return;
    let active = true;
    loadShanghan398()
      .then((data) => {
        if (active && data.clauses.length > 0) {
          setFullClauses(data.clauses);
        }
      })
      .catch(() => {
        // Keep curated 30-clause fallback if offline or fetch fails
      });
    return () => {
      active = false;
    };
  }, [open, fullClauses]);

  if (!open) return null;

  const currentHref = typeof window !== 'undefined' ? window.location.href : undefined;
  const shareUrl = resolveShareableGameUrl(currentHref);

  const selectedFull = fullClauses
    ? pickDailyShanghan398Clause(fullClauses, todayStr, quoteOffset)
    : null;

  const shanghanItem: ShanghanQuoteItem = selectedFull
    ? {
        id: selectedFull.id,
        clauseLabel: `《伤寒论》第 ${selectedFull.clauseNumber} 条 · ${selectedFull.chapter}`,
        category: selectedFull.category ?? `${selectedFull.section}病篇`,
        quote: `「${selectedFull.text}」`,
        commentary:
          selectedFull.commentary ??
          `节选自宋本《伤寒论·${selectedFull.chapter}》（全书 398 条之一），临证当合参脉证病机、观其脉证知犯何逆而随证治之。`,
      }
    : pickDailyShanghanQuote(todayStr, quoteOffset);

  const poolTotal = fullClauses ? fullClauses.length : 30;
  const fullShareText = buildShareCopyText(shanghanItem, shareUrl, 'full');
  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copyToClipboard = async (text: string, successMsg: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        notify(successMsg);
        return;
      }
    } catch {
      // Fall through to legacy textarea copy fallback
    }
    if (fallbackCopyText(text)) {
      notify(successMsg);
    } else {
      notify('浏览器限制自动复制，请长按下方网址手动复制分享。');
    }
  };

  const handleNativeShare = async () => {
    if (!canWebShare) return;
    try {
      await navigator.share({
        title: '杏林学徒 · 中医文字教学小游戏',
        text: `【${shanghanItem.clauseLabel}】${shanghanItem.quote}`,
        url: shareUrl,
      });
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        await copyToClipboard(
          fullShareText,
          '已为您复制今日《伤寒论》经文与游戏链接，可直接粘贴发给好友！'
        );
      }
    }
  };

  const handleRandomNext = () => {
    setQuoteOffset((cur) =>
      fullClauses ? pickRandomIndexOffset(fullClauses.length, cur) : pickNextRandomOffset(cur)
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: '680px' }}>
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid var(--border-hairline)',
            paddingBottom: '0.7rem',
            gap: '0.5rem',
          }}
        >
          <div>
            <h2 id="daily-share-modal-title" style={{ fontSize: '1.2rem' }}>
              每日分享 ·《伤寒论》日签与同行交流
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              从宋本《伤寒论》全书 {poolTotal} 条中每日随机撷取一句经文，一键携签分享给同道好友
            </p>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
            关闭
          </button>
        </div>

        {/* Section 1: Daily Random Shanghan Lun Clause Card */}
        <section className="daily-wisdom-card" aria-label="每日伤寒论随机经文">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.45rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span className="tag tag-cinnabar">宋本《伤寒论》全本 ({poolTotal}条)</span>
              <span className="tag tag-amber">
                {quoteOffset === 0 ? `今日日签 (${todayStr})` : '随机诵读'}
              </span>
            </div>
            <button
              id="btn-next-daily-wisdom"
              type="button"
              className="btn btn-sm"
              onClick={handleRandomNext}
            >
              随机换一句
            </button>
          </div>

          <div>
            <h3 style={{ fontSize: '1.05rem' }}>{shanghanItem.clauseLabel}</h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.12rem' }}>
              辨证纲目：{shanghanItem.category}
            </div>
          </div>

          <blockquote className="daily-wisdom-quote" style={{ margin: 0 }}>
            {shanghanItem.quote}
          </blockquote>

          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0 }}>
            <strong>经义按语：</strong>
            {shanghanItem.commentary}
          </p>
        </section>

        {/* Section 2: Fast Share Game URL */}
        <section
          style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}
          aria-label="分享游戏地址"
        >
          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.96rem' }}>
            快速分享游戏地址给朋友
          </strong>
          <div className="share-url-box">
            <input
              id="share-game-url-input"
              type="text"
              readOnly
              className="share-url-input"
              value={shareUrl}
              aria-label="游戏线上访问地址"
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              id="btn-copy-url-only"
              type="button"
              className="btn btn-sm"
              onClick={() =>
                copyToClipboard(shareUrl, '已复制《杏林学徒》游戏链接，快发给朋友吧！')
              }
            >
              仅复制链接
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
            <button
              id="btn-copy-full-share"
              type="button"
              className="btn btn-primary"
              style={{ flex: '1 1 210px' }}
              onClick={() =>
                copyToClipboard(
                  fullShareText,
                  '已复制「《伤寒论》经文 + 游戏地址」，可直接粘贴至微信分享！'
                )
              }
            >
              复制《伤寒论》日签 + 游戏地址
            </button>

            {canWebShare && (
              <button
                id="btn-native-web-share"
                type="button"
                className="btn btn-indigo"
                style={{ flex: '1 1 160px' }}
                onClick={handleNativeShare}
              >
                系统转发给好友
              </button>
            )}
          </div>
        </section>

        {/* Section 3: Peer TCM Exchange & Feedback WeChat QR */}
        <section className="wechat-exchange-card" aria-label="同行交流与问题建议微信">
          <div className="wechat-qr-frame">
            <img
              src={wechatQrImg}
              alt="青青中医·针药并用 同行交流与问题建议微信二维码"
              loading="lazy"
            />
          </div>
          <div className="wechat-exchange-info">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                flexWrap: 'wrap',
                justifyContent: 'inherit',
              }}
            >
              <span className="tag tag-sage">同行交流 · 问题建议</span>
            </div>
            <h3 style={{ fontSize: '1.05rem' }}>青青中医 · 针药并用</h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0 }}>
              欢迎中医同道、院校师生扫码添加微信，共同探讨中医理法方药与针药并用经验，或反馈教材勘误与游戏改进建议。
            </p>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
              提示：微信内打开可直接长按二维码识别；手机浏览器可截图后在微信「扫一扫」相册中识别。
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
