import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Send,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { ArenaStageId } from '../types/game';
import type {
  MpChatMessage,
  MpGameMode,
  MpRoomSettings,
  MpRoomSnapshot,
} from '../types/multiplayer';
import { ARENA_STAGES } from '../data/arenaLayout';
import { WEAPON_BY_ID } from '../data/weapons';

interface MultiplayerModalProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  room: MpRoomSnapshot | null;
  localPlayerId: string | null;
  initialRoomCode?: string;
  errorText: string | null;
  busy?: boolean;
  connected?: boolean;
  chatMessages: MpChatMessage[];
  onCreateRoom: (settings: MpRoomSettings) => void;
  onJoinRoom: (roomCode: string) => void;
  onLeaveRoom: () => void;
  onUpdateSettings: (partial: Partial<MpRoomSettings>) => void;
  onSwitchTeam: (team: 1 | 2) => void;
  onToggleReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onRejoinActiveMatch?: () => void;
  onSendChat: (text: string) => void;
  onOpenArmory: () => void;
  onOpenShop: () => void;
  onClose: () => void;
}

const BOT_PREVIEW_NAMES = [
  'BOT VIPER',
  'BOT TITAN',
  'BOT SPECTRE',
  'BOT FALCON',
  'BOT NOVA',
  'BOT REAPER',
  'BOT ORION',
  'BOT GHOST',
  'BOT BLAZE',
];

function normalizeRoomCodeInput(raw: string): string {
  const halfWidth = raw.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
  const urlMatch = halfWidth.match(/[?&]room=([a-zA-Z0-9]+)/i);
  const source = urlMatch ? urlMatch[1] : halfWidth;
  return source.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for iframe clipboard restrictions
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  playerName,
  onChangePlayerName,
  room,
  localPlayerId,
  initialRoomCode = '',
  errorText,
  busy = false,
  connected = false,
  chatMessages,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateSettings,
  onSwitchTeam,
  onToggleReady,
  onStartMatch,
  onRejoinActiveMatch,
  onSendChat,
  onOpenArmory,
  onOpenShop,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState(() => normalizeRoomCodeInput(initialRoomCode));
  const [createMode, setCreateMode] = useState<MpGameMode>('team_5v5');
  const [createStageId, setCreateStageId] = useState<ArenaStageId>('standard');
  const [createBotCount, setCreateBotCount] = useState(4);
  const [createDuration, setCreateDuration] = useState(180);
  const [createBotHpMatch, setCreateBotHpMatch] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);

  const isDevPreviewHost =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(normalizeRoomCodeInput(initialRoomCode));
    }
  }, [initialRoomCode]);

  const localPlayer = room?.players.find((p) => p.id === localPlayerId) ?? null;
  const isHost = Boolean(localPlayer?.isHost);

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!room) return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', room.roomCode);
    const text = kind === 'code' ? room.roomCode : url.toString();
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1800);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  // Compute balanced bot distribution preview for team mode
  const team1Bots: string[] = [];
  const team2Bots: string[] = [];
  if (room && room.settings.mode === 'team_5v5') {
    let t1 = room.players.filter((p) => p.team === 1).length;
    let t2 = room.players.filter((p) => p.team === 2).length;
    for (let i = 0; i < room.settings.botCount; i++) {
      if (t1 <= t2) {
        team1Bots.push(BOT_PREVIEW_NAMES[i % BOT_PREVIEW_NAMES.length]);
        t1++;
      } else {
        team2Bots.push(BOT_PREVIEW_NAMES[i % BOT_PREVIEW_NAMES.length]);
        t2++;
      }
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-[#05080f]/88 pointer-events-auto">
      <div className="w-full max-w-4xl max-h-[94dvh] flex flex-col rounded-xl bg-[#0d1422] border border-slate-700 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-800 bg-[#090e18]">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-white leading-tight">
                {room ? `プライベートルーム · ${room.roomCode}` : 'プライベートルーム対戦（PvP / BOT混在）'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {room
                  ? 'チーム戦・デスマッチ・BOT人数を自由に設定して友達と対戦できます'
                  : 'ルームを作成してコードを共有するか、友達のルームコードを入力して参加'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold border ${
                connected
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              {connected ? '接続済み' : '未接続'}
            </span>
            {room && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>退出</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto touch-pan-y p-4 sm:p-5 space-y-4">
          {isDevPreviewHost && (
            <div className="px-3.5 py-2 rounded-lg bg-amber-500/10 border border-amber-400/40 text-amber-200 text-[11px] leading-relaxed">
              現在は開発プレビューURL (ais-dev) です。同じ画面の別タブ同士では対戦できますが、別端末や友達と対戦する場合は画面右上の「共有」から公開URL (ais-pre) を開いて同じURL同士でルーム作成・参加してください。
            </div>
          )}
          {errorText && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/50 text-rose-200 text-xs font-semibold">
              {errorText}
            </div>
          )}

          {!room ? (
            <>
              {/* Nickname Input */}
              <div className="p-3.5 rounded-xl bg-[#090e18] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-200">プレイヤー名（対戦相手に表示）</div>
                  <div className="text-[11px] text-slate-400">最大16文字</div>
                </div>
                <input
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="VANGUARD-1"
                  className="w-full sm:w-64 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-400 outline-none text-sm font-semibold text-white"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Create Private Room Card */}
                <div className="p-4 rounded-xl bg-[#0a101c] border border-sky-500/35 space-y-3.5 flex flex-col justify-between">
                  <div className="space-y-3.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-sky-300">
                      <Crown className="w-4 h-4 text-amber-400" />
                      <span>新しいプライベートルームを作成</span>
                    </div>

                    {/* Mode */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-400 mb-1.5">対戦ルール</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setCreateMode('team_5v5')}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            createMode === 'team_5v5'
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Shield className="w-3.5 h-3.5 text-sky-400" />
                            <span>チーム戦</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">BLUE vs RED 協力戦</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreateMode('free_for_all')}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            createMode === 'free_for_all'
                              ? 'bg-amber-500/20 border-amber-400 text-white'
                              : 'bg-slate-900/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Swords className="w-3.5 h-3.5 text-amber-400" />
                            <span>デスマッチ</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">全員が敵の個人戦</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreateMode('duel')}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            createMode === 'duel'
                              ? 'bg-rose-500/20 border-rose-400 text-white'
                              : 'bg-slate-900/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Bot className="w-3.5 h-3.5 text-rose-400" />
                            <span>デュエル 1v1</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">適応BOTと1対1</div>
                        </button>
                      </div>
                    </div>

                    {/* Stage Selection */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-400 mb-1.5">対戦ステージ</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {ARENA_STAGES.map((st) => {
                          const active = createStageId === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setCreateStageId(st.id)}
                              className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-sky-500/20 border-sky-400 text-white'
                                  : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              <div className="text-[11px] font-bold truncate">{st.jpName}</div>
                              <div
                                className="text-[10px] font-semibold truncate mt-0.5"
                                style={{ color: st.accentColor }}
                              >
                                {st.badge}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Bot Count */}
                    {createMode === 'duel' ? (
                      <div className="p-2.5 rounded-lg bg-rose-950/30 border border-rose-500/40 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-rose-300 flex items-center gap-1">
                            <Bot className="w-3.5 h-3.5 text-rose-400" />
                            対戦相手AI
                          </span>
                          <span className="font-mono-num font-bold text-rose-200">
                            1体固定 · 1v1 適応AI
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-300 leading-relaxed">
                          あなたの使用武器・交戦距離・ジャンプ・ダッシュ・ガード・ステルスを試合中に学習し、同じ武装で模倣しながらLv.1→Lv.10へ強化されます。
                        </p>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1.5">
                          <span className="font-semibold text-slate-400 flex items-center gap-1">
                            <Bot className="w-3.5 h-3.5 text-cyan-400" />
                            追加するAIボット数
                          </span>
                          <span className="font-mono-num font-bold text-cyan-300">
                            {createBotCount === 0 ? '0体 (プレイヤー同士のみ)' : `${createBotCount}体`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={9}
                          step={1}
                          value={createBotCount}
                          onChange={(e) => setCreateBotCount(Number(e.target.value))}
                          className="w-full accent-cyan-400 cursor-pointer"
                        />
                        <div className="flex justify-between text-[10px] text-slate-500 font-mono-num">
                          <span>0 (PvPのみ)</span>
                          <span>4</span>
                          <span>9 (大混戦)</span>
                        </div>
                      </div>
                    )}

                    {/* Duration & Fair HP */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {[120, 180, 300].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setCreateDuration(sec)}
                            className={`px-2.5 py-1 rounded text-xs font-mono-num font-bold border cursor-pointer ${
                              createDuration === sec
                                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                                : 'bg-slate-900 border-slate-700 text-slate-400'
                            }`}
                          >
                            {sec / 60}分
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createBotHpMatch}
                          onChange={(e) => setCreateBotHpMatch(e.target.checked)}
                          className="accent-sky-400"
                        />
                        <span>BOT体力均等(150)</span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onCreateRoom({
                        mode: createMode,
                        stageId: createStageId,
                        botCount: createMode === 'duel' ? 1 : createBotCount,
                        durationSec: createDuration,
                        botHpMatch: createBotHpMatch,
                      })
                    }
                    className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                  >
                    <Crown className="w-4 h-4" />
                    <span>{busy ? '接続中...' : 'ルームを作成'}</span>
                  </button>
                </div>

                {/* Join Existing Room Card */}
                <div className="p-4 rounded-xl bg-[#0a101c] border border-slate-700 space-y-4 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                      <Users className="w-4 h-4 text-emerald-400" />
                      <span>友達のルームに参加</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      ホストから共有された5文字のルームコード、または招待URLを貼り付けてください。同じチームの仲間として共闘したり、敵同士で戦えます。
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                        ルームコード（例: K7X9P / URL貼付も可）
                      </label>
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(normalizeRoomCodeInput(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !busy && joinCode.trim().length >= 3) {
                            e.preventDefault();
                            onJoinRoom(joinCode.trim());
                          }
                        }}
                        placeholder="コードを入力"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-emerald-400 outline-none text-lg font-mono-num font-bold tracking-[0.25em] text-center text-white uppercase"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy || joinCode.trim().length < 3}
                    onClick={() => onJoinRoom(joinCode.trim())}
                    className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>{busy ? '参加処理中...' : 'このルームに参加'}</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Inside Room Lobby */
            <div className="space-y-4">
              {/* Invite & Room Code Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#09111f] border border-sky-500/40">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="text-[10px] font-bold text-sky-400 tracking-wider">PRIVATE ROOM CODE</div>
                    <div className="text-2xl font-mono-num font-bold tracking-[0.22em] text-white">
                      {room.roomCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('code')}
                      className="min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      {copiedKind === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-sky-400" />}
                      <span>{copiedKind === 'code' ? 'コピー完了' : 'コード'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy('link')}
                      className="min-h-[36px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-xs font-semibold text-sky-200 cursor-pointer"
                    >
                      {copiedKind === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5 text-sky-300" />}
                      <span>{copiedKind === 'link' ? 'URLコピー完了!' : '招待リンク'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenArmory}
                    className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                    <span>武器編成</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenShop}
                    className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/45 text-xs font-semibold text-cyan-200 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-cyan-400" />
                    <span>装備・ガジェット</span>
                  </button>
                </div>
              </div>

              {/* Match Settings Controls */}
              <div className="p-3.5 rounded-xl bg-[#090e18] border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-400 mr-1">ルール:</span>
                    {(['team_5v5', 'free_for_all', 'duel'] as MpGameMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ mode: m, ...(m === 'duel' ? { botCount: 1 } : {}) })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          room.settings.mode === m
                            ? m === 'duel'
                              ? 'bg-rose-500/20 border-rose-400 text-white'
                              : 'bg-sky-500/20 border-sky-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        } ${isHost ? 'cursor-pointer' : 'opacity-80 cursor-default'}`}
                      >
                        {m === 'team_5v5'
                          ? 'チーム戦 (BLUE vs RED)'
                          : m === 'duel'
                          ? 'デュエル 1v1 (適応BOT)'
                          : 'デスマッチ (全員敵)'}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs text-slate-300 font-semibold">BOT:</span>
                      {room.settings.mode === 'duel' ? (
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-xs font-mono-num font-bold text-rose-200">
                          1体固定 (適応デュエルBOT)
                        </span>
                      ) : isHost ? (
                        <div className="flex items-center gap-1">
                          {[0, 2, 4, 6, 8].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => onUpdateSettings({ botCount: n })}
                              className={`px-2 py-1 rounded text-xs font-mono-num font-bold border cursor-pointer ${
                                room.settings.botCount === n
                                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                          <select
                            aria-label="BOT数"
                            value={room.settings.botCount}
                            onChange={(e) => onUpdateSettings({ botCount: Number(e.target.value) })}
                            className="ml-1 px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-mono-num text-white cursor-pointer"
                          >
                            {Array.from({ length: 10 }, (_, i) => (
                              <option key={i} value={i}>
                                {i}体
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <span className="text-xs font-mono-num font-bold text-cyan-300">
                          {room.settings.botCount === 0 ? '0体 (PvPのみ)' : `${room.settings.botCount}体`}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {[120, 180, 300].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateSettings({ durationSec: sec })}
                          className={`px-2 py-1 rounded text-xs font-mono-num font-bold border ${
                            room.settings.durationSec === sec
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-slate-900 border-slate-700 text-slate-400'
                          } ${isHost ? 'cursor-pointer' : 'opacity-80 cursor-default'}`}
                        >
                          {sec / 60}分
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Stage Selector Row */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">ステージ:</span>
                  {ARENA_STAGES.map((st) => {
                    const active = (room.settings.stageId ?? 'standard') === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ stageId: st.id })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        } ${isHost ? 'cursor-pointer hover:border-slate-500' : 'opacity-85 cursor-default'}`}
                      >
                        <span>{st.jpName}</span>
                        <span
                          className="ml-1.5 text-[10px] font-semibold"
                          style={{ color: st.accentColor }}
                        >
                          ({st.badge})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Roster + Chat Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 space-y-3">
                  {room.settings.mode === 'duel' ? (
                    <div className="rounded-xl border border-rose-500/40 bg-[#0a101c] p-3.5 space-y-3">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                        <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                          <Bot className="w-4 h-4 text-rose-400" />
                          1v1 適応デュエル対戦カード
                        </span>
                        <span className="text-[10px] font-mono-num text-slate-400">
                          プレイヤー vs 模倣・学習BOT
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border border-sky-500/40 bg-sky-950/20 p-3 space-y-2">
                          <div className="text-xs font-bold text-sky-300 tracking-wider">
                            CHALLENGER (BLUE)
                          </div>
                          {room.players.map((p) => (
                            <div
                              key={p.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                                p.id === localPlayerId
                                  ? 'bg-amber-500/15 border-amber-400/60 text-white'
                                  : 'bg-slate-900/85 border-slate-800 text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-bold truncate">
                                  {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                  <span className="truncate">
                                    {p.name}
                                    {p.id === localPlayerId ? ' (あなた)' : ''}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  初期武装: {WEAPON_BY_ID[p.weaponId]?.jpName ?? p.weaponId}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 shrink-0">
                                {p.isHost ? 'HOST' : p.ready ? 'READY' : '待機中'}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="rounded-xl border border-rose-500/45 bg-rose-950/25 p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-rose-300 tracking-wider">
                              DUEL NEMESIS (RED)
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-[10px] font-mono-num font-bold text-rose-200">
                              Lv.1 → Lv.10
                            </span>
                          </div>
                          <div className="p-2.5 rounded-lg bg-slate-900/80 border border-rose-500/30 space-y-1.5">
                            <div className="flex items-center gap-2 text-xs font-bold text-white">
                              <Bot className="w-4 h-4 text-rose-400 shrink-0" />
                              <span>DUEL NEMESIS（適応AI）</span>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              あなたの装備武器・距離戦術・ジャンプ・ダッシュ・ガード・ステルスをリアルタイムで解析して模倣し、戦闘が続くほど精度と機動力が増します。
                            </p>
                          </div>
                        </div>
                      </div>

                      {room.players.length >= 2 && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-200">
                          ※ 現在プレイヤーが2人以上入室しているため、1人部屋にするか他ルール（チーム戦／デスマッチ）をご選択ください。
                        </div>
                      )}
                    </div>
                  ) : room.settings.mode === 'team_5v5' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {([1, 2] as const).map((teamNum) => {
                        const isBlue = teamNum === 1;
                        const teamPlayers = room.players.filter((p) => p.team === teamNum);
                        const teamBots = isBlue ? team1Bots : team2Bots;
                        const isMyTeam = localPlayer?.team === teamNum;
                        return (
                          <div
                            key={teamNum}
                            className={`rounded-xl border p-3 space-y-2 ${
                              isBlue
                                ? 'bg-sky-950/20 border-sky-500/40'
                                : 'bg-rose-950/20 border-rose-500/40'
                            }`}
                          >
                            <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                              <span
                                className={`text-xs font-bold tracking-wider ${
                                  isBlue ? 'text-sky-300' : 'text-rose-300'
                                }`}
                              >
                                {isBlue ? 'BLUE TEAM' : 'RED TEAM'} ({teamPlayers.length + teamBots.length})
                              </span>
                              {!isMyTeam && (
                                <button
                                  type="button"
                                  onClick={() => onSwitchTeam(teamNum)}
                                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-bold text-white cursor-pointer"
                                >
                                  このチームへ移動
                                </button>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              {teamPlayers.map((p) => (
                                <div
                                  key={p.id}
                                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                                    p.id === localPlayerId
                                      ? 'bg-amber-500/15 border-amber-400/60 text-white'
                                      : 'bg-slate-900/85 border-slate-800 text-slate-200'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 font-bold truncate">
                                      {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                      <span className="truncate">
                                        {p.name}
                                        {p.id === localPlayerId ? ' (あなた)' : ''}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 truncate">
                                      {WEAPON_BY_ID[p.weaponId]?.jpName ?? p.weaponId}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {p.isDisconnected && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40">
                                        再接続中
                                      </span>
                                    )}
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                        p.isHost
                                          ? 'bg-amber-500/20 text-amber-300'
                                          : p.ready
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-slate-800 text-slate-400'
                                      }`}
                                    >
                                      {p.isHost ? 'HOST' : p.ready ? 'READY' : '待機中'}
                                    </span>
                                  </div>
                                </div>
                              ))}

                              {teamBots.map((botName, i) => (
                                <div
                                  key={`${teamNum}-bot-${i}`}
                                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/50 border border-dashed border-slate-800 text-xs text-slate-400"
                                >
                                  <span className="flex items-center gap-1.5">
                                    <Bot className="w-3.5 h-3.5 text-cyan-400/80" />
                                    <span>{botName}</span>
                                  </span>
                                  <span className="text-[10px] font-mono-num text-slate-500">AI BOT</span>
                                </div>
                              ))}

                              {teamPlayers.length === 0 && teamBots.length === 0 && (
                                <div className="text-[11px] text-slate-500 py-3 text-center">
                                  メンバーなし
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Free-For-All Roster */
                    <div className="rounded-xl border border-amber-500/35 bg-[#0a101c] p-3 space-y-2">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
                        <span className="text-xs font-bold text-amber-300">
                          デスマッチ参戦メンバー ({room.players.length + room.settings.botCount}人)
                        </span>
                        <span className="text-[10px] text-slate-400">全員が敵のバトルロイヤル</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {room.players.map((p) => (
                          <div
                            key={p.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                              p.id === localPlayerId
                                ? 'bg-amber-500/15 border-amber-400/60 text-white'
                                : 'bg-slate-900/85 border-slate-800 text-slate-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-bold truncate">
                                {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                <span className="truncate">
                                  {p.name}
                                  {p.id === localPlayerId ? ' (あなた)' : ''}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {WEAPON_BY_ID[p.weaponId]?.jpName ?? p.weaponId}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {p.isDisconnected && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40">
                                  再接続中
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  p.isHost
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : p.ready
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {p.isHost ? 'HOST' : p.ready ? 'READY' : '待機中'}
                              </span>
                            </div>
                          </div>
                        ))}
                        {Array.from({ length: room.settings.botCount }, (_, i) => (
                          <div
                            key={`ffa-bot-${i}`}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/50 border border-dashed border-slate-800 text-xs text-slate-400"
                          >
                            <span className="flex items-center gap-1.5">
                              <Bot className="w-3.5 h-3.5 text-cyan-400/80" />
                              <span>{BOT_PREVIEW_NAMES[i % BOT_PREVIEW_NAMES.length]}</span>
                            </span>
                            <span className="text-[10px] font-mono-num text-slate-500">AI BOT</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Lobby Mini Chat */}
                <div className="rounded-xl border border-slate-800 bg-[#090e18] p-3 flex flex-col h-56 lg:h-auto">
                  <div className="text-xs font-bold text-slate-300 pb-1.5 border-b border-slate-800">
                    ルームチャット
                  </div>
                  <div className="flex-1 overflow-y-auto py-2 space-y-1.5 text-xs">
                    {chatMessages.length === 0 ? (
                      <div className="text-slate-500 text-[11px] text-center py-4">
                        招待リンクを友達に送って参加を待とう
                      </div>
                    ) : (
                      chatMessages.map((c) => (
                        <div key={c.id} className="leading-snug break-words">
                          <span
                            className={`font-bold mr-1.5 ${
                              c.senderTeam === 1 ? 'text-sky-300' : 'text-rose-300'
                            }`}
                          >
                            {c.senderName}:
                          </span>
                          <span className="text-slate-200">{c.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={handleChatSubmit} className="flex gap-1.5 pt-1.5 border-t border-slate-800">
                    <input
                      type="text"
                      maxLength={120}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="メッセージ..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-400 outline-none text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold cursor-pointer"
                      aria-label="送信"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Action Bar when in room */}
        {room && (
          <div className="px-4 py-3 sm:px-5 border-t border-slate-800 bg-[#090e18] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-400">
              参加プレイヤー: <span className="font-mono-num font-bold text-white">{room.players.length}</span>人 ·
              BOT:{' '}
              <span className="font-mono-num font-bold text-cyan-300">
                {room.settings.mode === 'duel' ? 1 : room.settings.botCount}
              </span>
              体
            </div>
            {room.phase === 'playing' && onRejoinActiveMatch ? (
              <button
                type="button"
                disabled={busy}
                onClick={onRejoinActiveMatch}
                className="min-h-[44px] flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{busy ? '復帰中...' : '進行中の試合に復帰する！'}</span>
              </button>
            ) : isHost ? (
              <button
                type="button"
                onClick={onStartMatch}
                className="min-h-[44px] flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>試合を開始する！</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleReady(!localPlayer?.ready)}
                className={`min-h-[44px] flex items-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-colors cursor-pointer ${
                  localPlayer?.ready
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{localPlayer?.ready ? '準備完了中（解除）' : '準備完了にする'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
