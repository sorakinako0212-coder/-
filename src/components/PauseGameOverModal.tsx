import React from 'react';
import {
  Anvil,
  Gem,
  Home,
  Play,
  RotateCcw,
  ShoppingBag,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { EXP_CHEST_COST } from '../data/weapons';
import { MatchResultStats } from '../types/game';

interface PauseModalProps {
  isMultiplayer?: boolean;
  onResume: () => void;
  onOpenArmory: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onReturnRoomLobby?: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  isMultiplayer = false,
  onResume,
  onOpenArmory,
  onOpenShop,
  onOpenSettings,
  onRestart,
  onReturnRoomLobby,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#05080f]/82">
      <div className="w-full max-w-sm [@media(max-height:520px)]:max-w-lg max-h-[94dvh] overflow-y-auto touch-pan-y rounded-xl bg-[#0d1422] border border-slate-700 p-5 sm:p-6 [@media(max-height:520px)]:p-4 space-y-4 sm:space-y-5 [@media(max-height:520px)]:space-y-3 shadow-2xl">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-white">
            {isMultiplayer ? 'メニュー（対戦中）' : '一時停止中'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {isMultiplayer
              ? 'プライベートルーム対戦は進行中です。武器・装備や感度の調整ができます。'
              : '装備・ガジェット・アーマー・感度・モードの変更や再出撃ができます。'}
          </p>
        </div>

        <div className="grid grid-cols-1 [@media(max-height:520px)]:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[44px] [@media(max-height:520px)]:col-span-2 w-full flex items-center justify-center gap-2 py-3 [@media(max-height:520px)]:py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>戦闘を再開</span>
          </button>

          <button
            type="button"
            onClick={onOpenArmory}
            className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-400 shrink-0" />
            <span>6枠ロードアウト編成</span>
          </button>

          <button
            type="button"
            onClick={onOpenShop}
            className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>ショップ・装備編成</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-amber-400 shrink-0" />
            <span>設定・タッチ調整</span>
          </button>

          {isMultiplayer && onReturnRoomLobby ? (
            <button
              type="button"
              onClick={onReturnRoomLobby}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-sky-500/50 text-sky-200 font-medium text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4 shrink-0 text-sky-400" />
              <span>ルームロビーへ戻る</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>最初からやり直す</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="min-h-[44px] [@media(max-height:520px)]:col-span-2 w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-transparent hover:bg-slate-800/70 text-slate-400 hover:text-slate-200 font-medium text-sm transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>タイトルへ戻る</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  stats: MatchResultStats;
  currentExp: number;
  onRetry: () => void;
  onReturnRoomLobby?: () => void;
  onOpenArmory: () => void;
  onOpenShop: () => void;
  onReturnTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  stats,
  currentExp,
  onRetry,
  onReturnRoomLobby,
  onOpenArmory,
  onOpenShop,
  onReturnTitle,
}) => {
  const isTimedMode = stats.gameMode !== 'wave';
  const isVictory = stats.outcome === 'victory';
  const isDraw = stats.outcome === 'draw';
  const rewardDiamonds = stats.rewardDiamonds ?? 0;
  const rewardSteel = stats.rewardSteel ?? 0;
  const rewardExp = stats.rewardExp ?? 0;
  const myTeamLabel = (stats.localTeam ?? 1) === 1 ? 'BLUE' : 'RED';
  const oppTeamLabel = (stats.localTeam ?? 1) === 1 ? 'RED' : 'BLUE';

  const heading =
    stats.gameMode === 'duel'
      ? isVictory
        ? 'DUEL 勝利！'
        : isDraw
        ? '引き分け (DRAW)'
        : 'DUEL 敗北...'
      : stats.gameMode === 'team_5v5'
      ? isVictory
        ? `${myTeamLabel} TEAM 勝利！`
        : isDraw
        ? '引き分け (DRAW)'
        : `${oppTeamLabel} TEAM 勝利（敗北）`
      : stats.gameMode === 'free_for_all'
      ? stats.playerRank === 1
        ? '1位 優勝！ (CHAMPION)'
        : `第${stats.playerRank}位 フィニッシュ`
      : '戦闘不能';

  const subHeading = stats.isMultiplayer
    ? stats.gameMode === 'duel'
      ? `プライベートルーム ${stats.roomCode ?? ''} · 1v1 適応デュエル結果`
      : stats.gameMode === 'team_5v5'
      ? `プライベートルーム ${stats.roomCode ?? ''} · チーム戦結果`
      : `プライベートルーム ${stats.roomCode ?? ''} · デスマッチ結果`
    : stats.gameMode === 'team_5v5'
    ? '5v5 チーム戦（3分試合結果）'
    : stats.gameMode === 'free_for_all'
    ? '10人デスマッチ（3分試合結果）'
    : 'MISSION FAILED';

  const borderClass = isVictory
    ? 'border-amber-400/70'
    : isDraw
    ? 'border-sky-400/60'
    : 'border-rose-500/55';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 bg-[#05080f]/86">
      <div
        className={`w-full ${
          isTimedMode ? 'max-w-xl' : 'max-w-md'
        } max-h-[94dvh] flex flex-col rounded-xl bg-[#0d1422] border ${borderClass} p-4 sm:p-6 space-y-3 sm:space-y-4 shadow-2xl overflow-y-auto touch-pan-y`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className={`text-xs font-bold tracking-wider ${
                isVictory ? 'text-amber-400' : isDraw ? 'text-sky-400' : 'text-rose-400'
              }`}
            >
              {subHeading}
            </div>
            <h2 className="text-2xl font-display font-bold text-white mt-0.5 flex items-center gap-2">
              {isVictory && <Trophy className="w-6 h-6 text-amber-400" />}
              <span>{heading}</span>
            </h2>
          </div>

          {(stats.gameMode === 'team_5v5' || stats.gameMode === 'duel') && (
            <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono-num">
              <div className="text-center">
                <div className="text-[10px] text-sky-400 font-bold">
                  {stats.gameMode === 'duel' ? 'YOU' : 'BLUE'}
                </div>
                <div className="text-lg font-bold text-sky-300">{stats.team1Score}</div>
              </div>
              <span className="text-slate-600 font-bold">-</span>
              <div className="text-center">
                <div className="text-[10px] text-rose-400 font-bold">
                  {stats.gameMode === 'duel' ? 'BOT' : 'RED'}
                </div>
                <div className="text-lg font-bold text-rose-300">{stats.team2Score}</div>
              </div>
            </div>
          )}
        </div>

        {stats.gameMode === 'duel' && stats.duelBotLevel !== undefined && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-950/25 border border-rose-500/35 text-xs">
            <span className="font-mono-num font-bold text-rose-300">
              最終BOT適応度: Lv.{stats.duelBotLevel}
            </span>
            <span className="text-slate-200 font-semibold">
              学習戦術: {stats.duelMimicStyle ?? '均衡適応型'}
            </span>
          </div>
        )}

        {/* Summary Metrics */}
        <div className="grid grid-cols-3 gap-3 py-2.5 border-y border-slate-800 text-center">
          {!isTimedMode ? (
            <div>
              <div className="text-[11px] text-slate-400">到達WAVE</div>
              <div className="text-2xl font-display font-bold font-mono-num text-amber-400">
                {stats.wave}
              </div>
            </div>
          ) : (
            <div>
              <div className="text-[11px] text-slate-400">最終順位</div>
              <div className="text-2xl font-display font-bold font-mono-num text-amber-400">
                #{stats.playerRank}
              </div>
            </div>
          )}
          <div>
            <div className="text-[11px] text-slate-400">キル / デス</div>
            <div className="text-2xl font-display font-bold font-mono-num text-sky-400">
              {stats.kills}
              {isTimedMode ? <span className="text-sm text-slate-400"> / {stats.deaths}</span> : null}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">SCORE</div>
            <div className="text-2xl font-display font-bold font-mono-num text-white">
              {stats.score.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Full Final Ranking Table for 5v5 and FFA */}
        {isTimedMode && stats.scoreboard.length > 0 && (
          <div className="overflow-y-auto touch-pan-y max-h-48 sm:max-h-60 shrink-0 rounded-lg border border-slate-800 bg-[#080d17]">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900/90 text-slate-400 sticky top-0">
                <tr>
                  <th className="py-2 px-2.5 font-semibold">順位</th>
                  <th className="py-2 px-2.5 font-semibold">プレイヤー</th>
                  {(stats.gameMode === 'team_5v5' || stats.gameMode === 'duel') && (
                    <th className="py-2 px-2 font-semibold">チーム</th>
                  )}
                  <th className="py-2 px-2 text-right font-semibold">K / D</th>
                  <th className="py-2 px-2.5 text-right font-semibold">SCORE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono-num">
                {stats.scoreboard.map((row, idx) => (
                  <tr
                    key={row.id}
                    className={
                      row.isPlayer
                        ? 'bg-amber-500/15 text-amber-200 font-bold'
                        : 'text-slate-200'
                    }
                  >
                    <td className="py-1.5 px-2.5">#{idx + 1}</td>
                    <td className="py-1.5 px-2.5 font-sans">
                      <span className="inline-flex items-center gap-1.5">
                        <span>
                          {row.isPlayer
                            ? stats.isMultiplayer
                              ? `${row.name} (あなた)`
                              : 'あなた (PLAYER)'
                            : row.name}
                        </span>
                        {row.isBot && (
                          <span className="px-1 py-0.2 rounded bg-slate-800 border border-slate-700 text-[9px] text-slate-400 font-mono-num">
                            BOT
                          </span>
                        )}
                      </span>
                    </td>
                    {(stats.gameMode === 'team_5v5' || stats.gameMode === 'duel') && (
                      <td className="py-1.5 px-2">
                        <span className={row.team === 1 ? 'text-sky-400' : 'text-rose-400'}>
                          {stats.gameMode === 'duel'
                            ? row.team === 1
                              ? 'YOU'
                              : 'BOT'
                            : row.team === 1
                            ? 'BLUE'
                            : 'RED'}
                        </span>
                      </td>
                    )}
                    <td className="py-1.5 px-2 text-right">
                      {row.kills} / {row.deaths}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-bold">
                      {row.score.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Earned Currency Rewards */}
        {(rewardDiamonds > 0 || rewardSteel > 0 || rewardExp > 0) && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#091220] border border-cyan-500/35 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                {isVictory ? '勝利報酬を獲得！' : '戦闘報酬を獲得'}
              </span>
              <div className="flex flex-wrap items-center gap-3.5 font-mono-num text-sm font-bold">
                {rewardDiamonds > 0 && (
                  <span className="flex items-center gap-1.5 text-cyan-300">
                    <Gem className="w-4 h-4 text-cyan-400" />
                    +{rewardDiamonds} ダイヤ
                  </span>
                )}
                {rewardSteel > 0 && (
                  <span className="flex items-center gap-1.5 text-amber-300">
                    <Anvil className="w-4 h-4 text-amber-400" />
                    +{rewardSteel} 鍛造鋼
                  </span>
                )}
                {rewardExp > 0 && (
                  <span className="flex items-center gap-1.5 text-violet-300">
                    <Sparkles className="w-4 h-4 text-violet-400" />
                    +{rewardExp} EXP
                  </span>
                )}
              </div>
            </div>
            {rewardExp > 0 && (
              <div className="flex items-center justify-between text-[11px] font-mono-num pt-1 border-t border-slate-800/80">
                <span className="text-slate-400">
                  ピックアップチェスト進捗 ({currentExp.toLocaleString()} / {EXP_CHEST_COST} EXP)
                </span>
                {currentExp >= EXP_CHEST_COST ? (
                  <span className="text-amber-300 font-bold">
                    ホーム画面で開封可能！
                  </span>
                ) : (
                  <span className="text-violet-300">
                    あと {EXP_CHEST_COST - currentExp} EXP
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2 pt-1">
          {stats.isMultiplayer && onReturnRoomLobby ? (
            <button
              type="button"
              onClick={onReturnRoomLobby}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>ルームロビーへ戻る</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>もう一度出撃する</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenArmory}
              className="min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-sky-400 shrink-0" />
              <span>武器編成</span>
            </button>

            <button
              type="button"
              onClick={onOpenShop}
              className="min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/45 text-cyan-200 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>ショップ・装備</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onReturnTitle}
            className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-transparent hover:bg-slate-800/70 text-slate-400 hover:text-slate-200 font-medium text-sm transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>タイトルへ戻る</span>
          </button>
        </div>
      </div>
    </div>
  );
};
