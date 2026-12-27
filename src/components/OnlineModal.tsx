import React, { useEffect, useState } from 'react';
import { Loader2, LogIn, PlusCircle, Users, X } from 'lucide-react';
import { normalizeLobbyCode } from '../game/lobbyLogic';

interface OnlineModalProps {
  initialJoinCode?: string | null;
  busy: boolean;
  errorFa: string | null;
  onCreateLobby: () => void;
  onJoinLobby: (code: string) => void;
  onClose: () => void;
}

export function OnlineModal({
  initialJoinCode,
  busy,
  errorFa,
  onCreateLobby,
  onJoinLobby,
  onClose,
}: OnlineModalProps) {
  const [codeInput, setCodeInput] = useState(initialJoinCode ?? '');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialJoinCode) setCodeInput(initialJoinCode);
  }, [initialJoinCode]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeLobbyCode(codeInput);
    if (!cleaned) {
      setLocalError('لطفاً یک کد ۶ رقمی معتبر وارد کنید.');
      return;
    }
    setLocalError(null);
    onJoinLobby(cleaned);
  };

  const displayError = localError || errorFa;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101522]/78 p-3 safe-hud-pad"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="آنلاین (بتا)"
        className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto modal-scroll flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#1A2438] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#4FC3F7]" />
            <h2 className="text-lg font-black text-[#4FC3F7]">آنلاین (بتا)</h2>
            <span className="px-2 py-0.5 rounded-lg bg-[#FFD54F] text-[#1A1820] text-[10px] font-black">
              P2P + Relay
            </span>
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5">
          {displayError && (
            <div
              role="alert"
              data-testid="online-entry-error"
              className="rounded-2xl border-2 border-[#C0392B] bg-[#FFEBEE] text-[#B71C1C] text-xs font-black px-3 py-2 text-center"
            >
              {displayError}
            </div>
          )}

          <button
            type="button"
            data-testid="btn-create-lobby"
            disabled={busy}
            onClick={() => {
              setLocalError(null);
              onCreateLobby();
            }}
            className="comic-btn w-full py-3.5 px-4 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-base font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <PlusCircle className="w-5 h-5" />}
            <span>ساخت لابی</span>
          </button>

          <div className="flex items-center gap-2 text-[11px] font-black text-[#57606F]">
            <span className="h-[2px] flex-1 bg-[#1A1820]/15 rounded" />
            <span>یا با کد ۶ رقمی وارد شوید</span>
            <span className="h-[2px] flex-1 bg-[#1A1820]/15 rounded" />
          </div>

          <form onSubmit={handleJoin} className="flex flex-col gap-2.5">
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              dir="ltr"
              data-testid="input-lobby-code"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="123456"
              className="w-full text-center tracking-[0.35em] text-xl font-black py-2.5 px-3 rounded-2xl border-[3px] border-[#1A1820] bg-white text-[#1A1820] outline-none focus:border-[#4FC3F7]"
            />
            <button
              type="submit"
              data-testid="btn-join-lobby"
              disabled={busy}
              className="comic-btn w-full py-3 px-4 rounded-2xl bg-[#4FC3F7] hover:bg-[#81D4FA] text-[#1A1820] text-base font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
              <span>پیوستن</span>
            </button>
          </form>

          <p className="text-[11px] font-bold text-[#57606F] text-center leading-relaxed">
            اتصال مستقیم WebRTC بین بازیکنان برقرار می‌شود و در صورت محدودیت شبکه، به‌طور خودکار از سرور کمکی Firebase استفاده می‌گردد.
          </p>
        </div>
      </div>
    </div>
  );
}
