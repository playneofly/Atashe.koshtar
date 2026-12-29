import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Loader2,
  LogOut,
  MessageSquare,
  Play,
  Settings,
  Share2,
  X,
} from 'lucide-react';
import { loadSubscriptionPerks } from '../game/subscriptionPerks';
import {
  buildInviteUrl,
  canHostStartLobby,
  countTeamPlayers,
  QUICK_CHAT_PRESETS,
  ROUND_WIN_OPTIONS,
} from '../game/lobbyLogic';
import { MAP_LIST } from '../game/map';
import {
  LobbyChatMessage,
  LobbyData,
  LobbySettings,
  ONLINE_MAX_PER_TEAM,
} from '../game/onlineTypes';
import { toFaDigits } from '../game/rules';
import { DIFFICULTY_META, TeamId } from '../game/types';
import { LobbyScene3D } from './LobbyScene3D';

interface OnlineLobbyViewProps {
  lobby: LobbyData;
  myUid: string;
  chatMessages: LobbyChatMessage[];
  noticeFa: { text: string; kind: 'info' | 'warn' | 'error' } | null;
  onSwitchTeam: (team: TeamId) => void;
  onToggleReady: () => void;
  onStartCountdown: () => void;
  onUpdateSettings: (partial: Partial<LobbySettings>) => void;
  onKickPlayer: (uid: string) => void;
  onSendQuickChat: (text: string) => void;
  onLeaveLobby: () => void;
  isSubscribed?: boolean;
  myDisplayName?: string;
}

export function OnlineLobbyView({
  lobby,
  myUid,
  chatMessages,
  noticeFa,
  onSwitchTeam,
  onToggleReady,
  onStartCountdown,
  onUpdateSettings,
  onKickPlayer,
  onSendQuickChat,
  onLeaveLobby,
  isSubscribed = false,
  myDisplayName = '',
}: OnlineLobbyViewProps) {
  const subPerks = loadSubscriptionPerks();
  const showFireTick = Boolean(isSubscribed && subPerks.fireTick);
  const showGradient = Boolean(isSubscribed && subPerks.gradientName);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [copiedState, setCopiedState] = useState<'code' | 'link' | null>(null);
  const [countdownNum, setCountdownNum] = useState<number>(3);

  const players = Object.values(lobby.players ?? {}).filter(Boolean);
  const me = lobby.players?.[myUid] ?? null;
  const isHost = lobby.hostUid === myUid;
  const blueCount = countTeamPlayers(lobby.players, 'blue');
  const redCount = countTeamPlayers(lobby.players, 'red');
  const startCheck = canHostStartLobby(lobby, myUid);
  const loadedCount = players.filter((p) => p.loaded).length;
  const latestChat = chatMessages.slice(-2);

  useEffect(() => {
    if (lobby.status !== 'countdown' || !lobby.countdownEndsAt) return;
    const update = () => {
      const left = Math.max(1, Math.ceil(((lobby.countdownEndsAt ?? 0) - Date.now()) / 1000));
      setCountdownNum(left);
    };
    update();
    const id = window.setInterval(update, 120);
    return () => window.clearInterval(id);
  }, [lobby.status, lobby.countdownEndsAt]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(lobby.code);
      setCopiedState('code');
      window.setTimeout(() => setCopiedState(null), 1800);
    } catch {
      setCopiedState(null);
    }
  };

  const handleShareInvite = async () => {
    const url = buildInviteUrl(lobby.code);
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'آتش کشتار — دعوت به لابی',
          text: `کد لابی: ${lobby.code}`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedState('link');
      window.setTimeout(() => setCopiedState(null), 1800);
    } catch {
      setCopiedState(null);
    }
  };

  const currentMapName = MAP_LIST.find((m) => m.id === lobby.settings.mapId)?.nameFa ?? 'اسکله آفتاب';

  return (
    <div
      dir="rtl"
      data-testid="online-lobby-screen"
      className="fixed inset-0 z-40 w-[100dvw] h-[100dvh] bg-[#131926] overflow-hidden select-none"
    >
      {/* Live 3D CS2-Style Arena with Both Teams */}
      <LobbyScene3D
        players={players}
        hostUid={lobby.hostUid}
        myUid={myUid}
        onKick={isHost ? onKickPlayer : undefined}
      />

      {/* Top Bar */}
      <div
        className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 py-2 pointer-events-none"
        style={{
          paddingTop: 'max(8px, env(safe-area-inset-top))',
          paddingLeft: 'max(10px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {/* Right side: Leave + Room Code + Copy/Share */}
        <div className="flex items-center gap-1.5 pointer-events-auto flex-wrap">
          <button
            type="button"
            data-testid="btn-leave-lobby"
            onClick={onLeaveLobby}
            className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#FF5252] hover:bg-[#FF6B6B] text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>

          <div className="comic-box bg-[#101622]/92 text-[#FFFDF2] border-[#4FC3F7] rounded-xl px-2.5 py-1 flex items-center gap-1.5">
            <span className="text-[10px] font-bold text-[#90CAF9]">کد:</span>
            <span dir="ltr" className="text-sm font-black tracking-[0.18em] text-[#FFD54F] tabular-nums">
              {lobby.code}
            </span>
          </div>

          {(showFireTick || showGradient) && (
            <div className="comic-box bg-[#101622]/92 border-[#FF4757] rounded-xl px-2.5 py-1 flex items-center gap-1 text-[11px] font-black">
              {showFireTick && <Flame className="w-3.5 h-3.5 fill-current text-[#FF4757] animate-pulse shrink-0" />}
              <span
                className={
                  showGradient
                    ? 'bg-gradient-to-r from-[#FF4757] via-[#FFD54F] to-[#FF6B6B] bg-clip-text text-transparent'
                    : 'text-white'
                }
              >
                {myDisplayName || me?.name || 'بازیکن ویژه'}
              </span>
            </div>
          )}

          <button
            type="button"
            data-testid="btn-copy-code"
            onClick={() => void handleCopyCode()}
            className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#FFFDF2] text-[#1A1820] text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            {copiedState === 'code' ? <Check className="w-3.5 h-3.5 text-[#1E8449]" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedState === 'code' ? 'کپی شد' : 'کپی کد'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-share-invite"
            onClick={() => void handleShareInvite()}
            className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#4FC3F7] text-[#1A1820] text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            {copiedState === 'link' ? <Check className="w-3.5 h-3.5 text-[#1E8449]" /> : <Share2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedState === 'link' ? 'لینک کپی شد' : 'لینک دعوت'}</span>
          </button>
        </div>

        {/* Center: Team Counts + Map pill */}
        <div className="hidden md:flex items-center gap-2 pointer-events-none">
          <span className="px-2.5 py-1 rounded-xl bg-[#0C2540]/92 border-2 border-[#4FC3F7] text-[#E3F2FD] text-xs font-black tabular-nums">
            آبی {toFaDigits(blueCount)}/{toFaDigits(ONLINE_MAX_PER_TEAM)}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-[#101622]/90 border-2 border-[#FFD54F] text-[#FFD54F] text-[11px] font-black">
            {currentMapName} · {toFaDigits(lobby.settings.roundsToWin)} راند
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-[#3D1414]/92 border-2 border-[#FF5252] text-[#FFEBEE] text-xs font-black tabular-nums">
            قرمز {toFaDigits(redCount)}/{toFaDigits(ONLINE_MAX_PER_TEAM)}
          </span>
        </div>

        {/* Left side: Host settings + Quick chat */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            data-testid="btn-toggle-chat"
            onClick={() => {
              setChatOpen((v) => !v);
              setSettingsOpen(false);
            }}
            className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#FFFDF2] text-[#1A1820] text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#1E88E5]" />
            <span className="hidden sm:inline">چت سریع</span>
          </button>

          {isHost && (
            <button
              type="button"
              data-testid="btn-lobby-settings"
              onClick={() => {
                setSettingsOpen((v) => !v);
                setChatOpen(false);
              }}
              className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#FFD54F] text-[#1A1820] text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تنظیمات</span>
            </button>
          )}
        </div>
      </div>

      {/* Status Notice Toast */}
      {noticeFa && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1 rounded-xl border-2 text-[11px] font-black shadow-lg ${
            noticeFa.kind === 'error'
              ? 'bg-[#FFEBEE] border-[#C0392B] text-[#B71C1C]'
              : noticeFa.kind === 'warn'
                ? 'bg-[#FFF3E0] border-[#E67E22] text-[#9A3412]'
                : 'bg-[#101622]/92 border-[#4FC3F7] text-[#E3F2FD]'
          }`}
          style={{ top: 'max(54px, calc(env(safe-area-inset-top) + 46px))' }}
        >
          {noticeFa.text}
        </div>
      )}

      {/* Compact Recent Chat Messages Overlay */}
      {latestChat.length > 0 && !chatOpen && (
        <div
          className="fixed z-20 pointer-events-none flex flex-col gap-1 max-w-[230px]"
          style={{
            bottom: 'max(66px, calc(env(safe-area-inset-bottom) + 58px))',
            right: 'max(10px, env(safe-area-inset-right))',
          }}
        >
          {latestChat.map((m) => (
            <div
              key={m.id}
              className={`px-2.5 py-1 rounded-xl text-[10px] font-black border shadow ${
                m.team === 'blue'
                  ? 'bg-[#0C2540]/88 border-[#4FC3F7]/70 text-[#E3F2FD]'
                  : 'bg-[#3D1414]/88 border-[#FF5252]/70 text-[#FFEBEE]'
              }`}
            >
              <span className="opacity-75">{m.name}: </span>
              <span>{m.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Quick Chat Drawer */}
      {chatOpen && (
        <div
          className="fixed z-30 comic-box bg-[#FFFDF2]/98 text-[#1A1820] rounded-2xl p-2.5 w-[250px] max-h-[65dvh] overflow-y-auto modal-scroll flex flex-col gap-2"
          style={{
            top: 'max(54px, calc(env(safe-area-inset-top) + 46px))',
            left: 'max(10px, env(safe-area-inset-left))',
          }}
        >
          <div className="flex items-center justify-between text-xs font-black">
            <span>پیام‌های سریع</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="w-6 h-6 rounded-lg bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_CHAT_PRESETS.map((msg) => (
              <button
                key={msg}
                type="button"
                onClick={() => {
                  onSendQuickChat(msg);
                  setChatOpen(false);
                }}
                className="comic-btn px-2 py-1.5 rounded-xl bg-[#E3F2FD] hover:bg-[#BBDEFB] text-[#1A1820] text-[10px] font-black cursor-pointer"
              >
                {msg}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Host Settings Panel */}
      {isHost && settingsOpen && (
        <div
          className="fixed z-30 comic-box bg-[#FFFDF2]/98 text-[#1A1820] rounded-2xl p-3 w-[280px] sm:w-[310px] max-h-[72dvh] overflow-y-auto modal-scroll flex flex-col gap-2.5 text-xs font-black"
          style={{
            top: 'max(54px, calc(env(safe-area-inset-top) + 46px))',
            left: 'max(10px, env(safe-area-inset-left))',
          }}
        >
          <div className="flex items-center justify-between">
            <span>تنظیمات میزبان</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="w-6 h-6 rounded-lg bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-[#57606F]">نقشه</span>
            <div className="grid grid-cols-2 gap-1">
              {MAP_LIST.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ mapId: m.id })}
                  className={`py-1.5 px-1 rounded-xl border-2 text-[10px] cursor-pointer ${
                    lobby.settings.mapId === m.id
                      ? 'bg-[#FFD54F] border-[#1A1820]'
                      : 'bg-white border-[#1A1820]/25'
                  }`}
                >
                  {m.nameFa}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-[#57606F]">راندهای برد</span>
            <div className="grid grid-cols-4 gap-1">
              {ROUND_WIN_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateSettings({ roundsToWin: r })}
                  className={`py-1 rounded-xl border-2 text-[11px] tabular-nums cursor-pointer ${
                    lobby.settings.roundsToWin === r
                      ? 'bg-[#4FC3F7] border-[#1A1820]'
                      : 'bg-white border-[#1A1820]/25'
                  }`}
                >
                  {toFaDigits(r)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span>پر کردن با ربات</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ fillBots: !lobby.settings.fillBots })}
              className={`px-3 py-1 rounded-xl border-2 text-[10px] cursor-pointer ${
                lobby.settings.fillBots ? 'bg-[#2ED573] text-white border-[#1A1820]' : 'bg-[#ECEFF1] border-[#1A1820]/30'
              }`}
            >
              {lobby.settings.fillBots ? 'روشن' : 'خاموش'}
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-[#57606F]">سختی ربات‌ها</span>
            <div className="grid grid-cols-4 gap-1">
              {DIFFICULTY_META.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onUpdateSettings({ botDifficulty: d.id })}
                  className={`py-1 rounded-xl border-2 text-[10px] cursor-pointer ${
                    lobby.settings.botDifficulty === d.id
                      ? 'bg-[#4FC3F7] border-[#1A1820]'
                      : 'bg-white border-[#1A1820]/25'
                  }`}
                >
                  {d.labelFa}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span>آتش خودی (Friendly Fire)</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ friendlyFire: !lobby.settings.friendlyFire })}
              className={`px-3 py-1 rounded-xl border-2 text-[10px] cursor-pointer ${
                lobby.settings.friendlyFire ? 'bg-[#FF5252] text-white border-[#1A1820]' : 'bg-[#ECEFF1] border-[#1A1820]/30'
              }`}
            >
              {lobby.settings.friendlyFire ? 'روشن' : 'خاموش'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Controls Bar */}
      <div
        className="fixed bottom-0 left-0 right-0 z-20 flex items-center justify-between gap-2 px-3 py-2 pointer-events-none"
        style={{
          paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(10px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {/* Switch Team Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            data-testid="btn-switch-blue"
            disabled={me?.team === 'blue' || blueCount >= ONLINE_MAX_PER_TEAM || lobby.status !== 'lobby'}
            onClick={() => onSwitchTeam('blue')}
            className="comic-btn px-2.5 sm:px-3 py-2 rounded-xl bg-[#0C2540]/95 border-[#4FC3F7] text-[#E3F2FD] text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#4FC3F7]" />
            <span>آبی ({toFaDigits(blueCount)}/۵)</span>
          </button>

          <button
            type="button"
            data-testid="btn-switch-red"
            disabled={me?.team === 'red' || redCount >= ONLINE_MAX_PER_TEAM || lobby.status !== 'lobby'}
            onClick={() => onSwitchTeam('red')}
            className="comic-btn px-2.5 sm:px-3 py-2 rounded-xl bg-[#3D1414]/95 border-[#FF5252] text-[#FFEBEE] text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#FF5252]" />
            <span>قرمز ({toFaDigits(redCount)}/۵)</span>
          </button>
        </div>

        {/* Ready + Host Start */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {!isHost && (
            <button
              type="button"
              data-testid="btn-toggle-ready"
              disabled={lobby.status !== 'lobby'}
              onClick={onToggleReady}
              className={`comic-btn px-5 py-2.5 rounded-2xl text-sm font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                me?.ready
                  ? 'bg-[#2ED573] text-white comic-outline-sm'
                  : 'bg-[#FFD54F] text-[#1A1820]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{me?.ready ? 'آماده‌ام!' : 'اعلام آمادگی'}</span>
            </button>
          )}

          {isHost && (
            <button
              type="button"
              data-testid="btn-host-start"
              disabled={!startCheck.ok}
              title={startCheck.reasonFa ?? ''}
              onClick={onStartCountdown}
              className="comic-btn px-5 sm:px-7 py-2.5 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-sm sm:text-base font-black comic-outline-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>شروع مسابقه</span>
            </button>
          )}
        </div>
      </div>

      {/* Host Start Hint when waiting on ready players */}
      {isHost && !startCheck.ok && lobby.status === 'lobby' && startCheck.reasonFa && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 py-1 rounded-xl bg-[#101622]/85 border border-[#FFD54F]/60 text-[#FFD54F] text-[10px] font-black"
          style={{ bottom: 'max(58px, calc(env(safe-area-inset-bottom) + 52px))' }}
        >
          {startCheck.reasonFa}
        </div>
      )}

      {/* 3-2-1 Countdown Overlay */}
      {lobby.status === 'countdown' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#101522]/65 backdrop-blur-sm">
          <div className="text-7xl sm:text-8xl font-black text-[#FFD54F] comic-outline animate-bounce tabular-nums">
            {toFaDigits(countdownNum)}
          </div>
          <div className="mt-2 text-lg font-black text-white">مسابقه در حال شروع است...</div>
        </div>
      )}

      {/* Loading Screen — waits until every player has loaded */}
      {lobby.status === 'loading' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#101522]/92 p-4 text-center gap-3">
          <Loader2 className="w-10 h-10 text-[#4FC3F7] animate-spin" />
          <h2 className="text-xl font-black text-[#FFD54F]">در حال بارگذاری نقشه {currentMapName}...</h2>
          <p className="text-xs font-bold text-[#B0BEC5] tabular-nums">
            آماده شده: {toFaDigits(loadedCount)} از {toFaDigits(players.length)} بازیکن
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 max-w-md">
            {players.map((p) => (
              <span
                key={p.uid}
                className={`px-2.5 py-1 rounded-xl border text-[11px] font-black flex items-center gap-1 ${
                  p.loaded
                    ? 'bg-[#1E8449]/35 border-[#2ED573] text-[#2ED573]'
                    : 'bg-white/10 border-white/25 text-white/80'
                }`}
              >
                {p.loaded && <CheckCircle2 className="w-3 h-3" />}
                <span>{p.name}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
