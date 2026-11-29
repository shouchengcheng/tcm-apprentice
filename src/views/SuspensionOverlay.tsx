import { useMemo, useState } from 'react';
import { useGame } from '../context/useGame';
import { buildRevivalExamQuestions } from '../engine/governance';
import { getGlobalRankMeta } from '../engine/skills';

export function SuspensionOverlay() {
  const { save, submitRevivalExam } = useGame();
  const [inExam, setInExam] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const questions = useMemo(() => buildRevivalExamQuestions(save), [save]);
  const rankMeta = getGlobalRankMeta(save.player.globalRank);

  if (!save.governance.isSuspended) return null;

  const startExam = () => {
    setInExam(true);
    setCursor(0);
    setPickedIndex(null);
    setCorrectCount(0);
    setFinished(false);
  };

  const currentQ = questions[cursor];

  const handlePick = (idx: number) => {
    if (pickedIndex !== null || !currentQ) return;
    setPickedIndex(idx);
    if (idx === currentQ.quiz.answerIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNext = () => {
    if (cursor + 1 < questions.length) {
      setCursor((c) => c + 1);
      setPickedIndex(null);
    } else {
      setFinished(true);
      submitRevivalExam(correctCount, questions.length);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="suspension-title"
    >
      <div className="modal-sheet" style={{ maxWidth: '680px' }}>
        {!inExam ? (
          <>
            <div className="callout-box callout-danger">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span className="tag tag-danger">GAME OVER · 太医署封馆整顿令</span>
                <span className="tag">累计封馆 {save.governance.suspensionCount} 次</span>
              </div>
              <h2 id="suspension-title" style={{ fontSize: '1.3rem', marginTop: '0.5rem' }}>
                悬壶声誉归零 · 医馆暂予封停整顿
              </h2>
              <p style={{ fontSize: '0.9rem', marginTop: '0.4rem' }}>
                因临床屡犯重大用药/刺灸禁忌（如十八反、妊娠禁刺、寒热大误或审方漏放毒方），太医署已暂封医馆并暂停账房诊金收益。
              </p>
            </div>

            <div className="grid-2">
              <div className="callout-box">
                <strong style={{ fontFamily: 'var(--font-serif)' }}>本次整顿惩戒：</strong>
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem', fontSize: '0.86rem' }}>
                  <li>没收 30% 铜钱充作病患抚恤（保底留存 30 铜钱）</li>
                  <li>总医阶已黜落至当前：<strong>Lv.{rankMeta.rank} {rankMeta.title}</strong></li>
                  <li>连续晨课打卡天数已清零</li>
                </ul>
              </div>
              <div className="callout-box callout-success">
                <strong style={{ fontFamily: 'var(--font-serif)' }}>心血永久保留：</strong>
                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem', fontSize: '0.86rem' }}>
                  <li>已解锁的六脉专业与教材书卷 <strong>100% 保留</strong></li>
                  <li>百宝阁永久秘技与万卷藏书图鉴 <strong>绝不删档</strong></li>
                  <li>通过下方 <strong>5 道安全红线复业考核（对 ≥4 题）</strong> 即可揭封复业！</li>
                </ul>
              </div>
            </div>

            <button
              id="btn-start-revival-exam"
              type="button"
              className="btn btn-primary btn-mobile-full"
              onClick={startExam}
            >
              回炉重考 · 开启太医署复业考核（5 题）
            </button>
          </>
        ) : finished ? (
          <>
            <div className="callout-box callout-danger">
              <h2 style={{ fontSize: '1.2rem' }}>
                复业考核未通过（答对 {correctCount} / {questions.length} 题）
              </h2>
              <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
                须答对至少 4 题方可证明已牢记中医安全红线。请静心复盘后再次应考！
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-mobile-full"
              onClick={startExam}
            >
              再次参加复业考核
            </button>
          </>
        ) : (
          currentQ && (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.5rem',
                  borderBottom: '1px solid var(--border-hairline)',
                  paddingBottom: '0.65rem',
                }}
              >
                <div>
                  <span className="tag tag-cinnabar">{currentQ.tag}</span>
                  <h2 id="suspension-title" style={{ fontSize: '1.12rem', marginTop: '0.3rem' }}>
                    复业考核第 {cursor + 1} / {questions.length} 题
                  </h2>
                </div>
                <span className="tag tag-amber">当前已对 {correctCount} 题（需 ≥4）</span>
              </div>

              <p style={{ fontSize: '0.98rem', fontWeight: 600, margin: 0 }}>
                {currentQ.quiz.stem}
              </p>

              <div className="option-list">
                {currentQ.quiz.options.map((opt, idx) => {
                  const isAnswered = pickedIndex !== null;
                  const isRight = idx === currentQ.quiz.answerIndex;
                  const isPicked = idx === pickedIndex;
                  let cls = 'option-btn';
                  if (isAnswered && isRight) cls += ' correct';
                  else if (isAnswered && isPicked && !isRight) cls += ' wrong';
                  return (
                    <button
                      key={opt}
                      type="button"
                      className={cls}
                      disabled={isAnswered}
                      onClick={() => handlePick(idx)}
                    >
                      <span>{String.fromCharCode(65 + idx)}.</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {pickedIndex !== null && (
                <>
                  <div
                    className={`callout-box ${
                      pickedIndex === currentQ.quiz.answerIndex ? 'callout-success' : 'callout-danger'
                    }`}
                  >
                    <strong>
                      {pickedIndex === currentQ.quiz.answerIndex ? '辨析准确！' : '切记此红线！'}
                    </strong>{' '}
                    {currentQ.quiz.explanation}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-mobile-full"
                    onClick={handleNext}
                  >
                    {cursor + 1 < questions.length ? '下一题' : '提交复业考卷'}
                  </button>
                </>
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}
