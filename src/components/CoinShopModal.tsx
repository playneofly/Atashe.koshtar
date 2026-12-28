import React, { useState } from 'react';
import { Gift, Lock, X } from 'lucide-react';
import { formatCoinsFa } from '../game/rules';
import { PookehIcon } from './Icons';

interface CoinPackDef {
  id: string;
  titleFa: string;
  coins: number;
  imageSrc: string;
  imageAlt: string;
  accentBg: string;
}

const COIN_PACKS: CoinPackDef[] = [
  {
    id: 'pack_pouch',
    titleFa: 'کیسه پوکه',
    coins: 500,
    imageSrc: '/src/assets/images/coin_pack_pouch_1798477606346.jpg',
    imageAlt: 'کیسه پر از پوکه‌های طلایی',
    accentBg: 'from-[#FFF4D6] to-[#FFE29A]',
  },
  {
    id: 'pack_stack',
    titleFa: 'پشته پوکه طلایی',
    coins: 1500,
    imageSrc: '/src/assets/images/coin_pack_stack_1798477607486.jpg',
    imageAlt: 'دسته‌های پوکه و شمش طلا',
    accentBg: 'from-[#2A2D36] to-[#1A1C22]',
  },
  {
    id: 'pack_chest',
    titleFa: 'صندوق پوکه',
    coins: 5000,
    imageSrc: '/src/assets/images/coin_pack_chest_1798477607528.jpg',
    imageAlt: 'صندوقچه بازشده پر از پوکه طلا',
    accentBg: 'from-[#263238] to-[#171E22]',
  },
  {
    id: 'pack_vault',
    titleFa: 'خزانه پوکه',
    coins: 12000,
    imageSrc: '/src/assets/images/coin_pack_vault_1798477607657.jpg',
    imageAlt: 'خزانه سلطنتی مملو از پوکه‌های طلا',
    accentBg: 'from-[#1B2336] to-[#111622]',
  },
];

interface CoinShopModalProps {
  coins: number;
  onOpenRedeem?: () => void;
  onOpenAtashiVizheh?: () => void;
  onClose: () => void;
}

export function CoinShopModal({ coins, onOpenRedeem, onOpenAtashiVizheh, onClose }: CoinShopModalProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/70 p-3"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="فروشگاه پوکه"
        data-testid="coin-shop-modal"
        className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2.5">
            <PookehIcon className="w-5 h-5 shrink-0" />
            <h2 className="text-lg sm:text-xl font-black text-[#FFD54F] whitespace-nowrap">
              فروشگاه پوکه و اشتراک ویژه
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#FFFDF2] tabular-nums whitespace-nowrap">
              <PookehIcon className="w-4 h-4 shrink-0" />
              <span>{formatCoinsFa(coins)}</span>
            </span>
            <button
              type="button"
              aria-label="بستن"
              onClick={onClose}
              className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="modal-scroll overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#4A5568]">
            <span>بسته‌های پوکه و اشتراک ۳۰ روزه آتشی ویژه</span>
            {onOpenRedeem && (
              <button
                type="button"
                data-testid="btn-shop-to-redeem"
                onClick={() => {
                  onClose();
                  onOpenRedeem();
                }}
                className="comic-btn px-3 py-1.5 rounded-xl bg-[#E8F8F0] hover:bg-[#D1F2E0] text-[#1E8449] text-xs font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Gift className="w-3.5 h-3.5 shrink-0" />
                <span>کد هدیه</span>
              </button>
            )}
          </div>

          {/* Atashi Vizheh Subscription Promo Card */}
          {onOpenAtashiVizheh && (
            <div className="rounded-2xl border-[2.5px] border-[#1A1820] bg-gradient-to-r from-[#FF6B6B] to-[#FF4757] p-4 text-white shadow-md flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex flex-col gap-1 text-center sm:text-right">
                <div className="inline-flex items-center justify-center sm:justify-start gap-1 text-[11px] font-black bg-white/20 px-2.5 py-0.5 rounded-lg w-fit">
                  <span>🔥 اشتراک آتشی ویژه (۳۰ روزه)</span>
                </div>
                <h3 className="text-sm sm:text-base font-black">۱۲ مزیت انحصاری: آتش متحرک، 2x پوکه، چرخ ایموت، موزیک MVP و...</h3>
              </div>
              <button
                type="button"
                data-testid="btn-open-atashi-from-shop"
                onClick={() => {
                  onClose();
                  onOpenAtashiVizheh();
                }}
                className="comic-btn px-4 py-2.5 rounded-xl bg-[#FFD54F] hover:bg-[#FFE082] text-[#1A1820] text-xs sm:text-sm font-black shrink-0 cursor-pointer whitespace-nowrap"
              >
                مشاهده و خرید (۳۵۰,۰۰۰ پوکه)
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {COIN_PACKS.map((pack) => {
              const imgFailed = Boolean(failedImages[pack.id]);
              return (
                <div
                  key={pack.id}
                  data-testid={`coin-pack-${pack.id}`}
                  className="rounded-2xl border-[2.5px] border-[#1A1820] bg-[#FFF8E7] p-2.5 sm:p-3 flex flex-col gap-2.5 shadow-[0_3px_0_#1A1820]"
                >
                  <div
                    className={`relative w-full aspect-square rounded-xl overflow-hidden border-2 border-[#1A1820] bg-gradient-to-br ${pack.accentBg} flex items-center justify-center`}
                  >
                    {!imgFailed ? (
                      <img
                        src={pack.imageSrc}
                        alt={pack.imageAlt}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [pack.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1.5 p-3 text-center">
                        <PookehIcon className="w-10 h-10" />
                        <span className="text-xs font-black text-[#FFFDF2]">{pack.titleFa}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 text-center">
                    <div className="text-xs font-black text-[#4A5568] truncate">{pack.titleFa}</div>
                    <div className="text-base sm:text-lg font-black text-[#1A1820] tabular-nums flex items-center justify-center gap-1">
                      <PookehIcon className="w-4 h-4 shrink-0" />
                      <span>{formatCoinsFa(pack.coins)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-testid={`btn-buy-${pack.id}`}
                    className="w-full min-h-[40px] py-2 px-3 rounded-xl border-2 border-[#1A1820]/30 bg-[#CBD5E1] text-[#475569] text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>به زودی</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
