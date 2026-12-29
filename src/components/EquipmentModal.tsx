import React, { useMemo, useState } from 'react';
import { Check, Eye, Flame, Shield, Sparkles, Star, Swords, User, X } from 'lucide-react';
import { ARSENAL, ArsenalItem, WeaponCategory } from '../game/arsenal';
import {
  CHARACTER_SKINS,
  CharacterSkinDef,
  CharacterTeamId,
  CosmeticSaveState,
  CosmeticSkinDef,
  getCharacterSkinsForTeam,
  getEquippedCharacterIdForTeam,
  getEquippedSkinForTarget,
  getSkinsForTarget,
  KNIVES,
  KnifeDef,
  TIER_META,
} from '../game/cosmetics';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import { PookehIcon, WeaponSilhouette } from './Icons';
import { WeaponPreview3D } from './WeaponPreview3D';

type EquipTab = 'weapons' | 'knives' | 'grenades' | 'characters';

interface EquipmentModalProps {
  coins: number;
  favoriteId: string;
  cosmetics: CosmeticSaveState;
  onSelectFavorite: (id: string) => void;
  onEquipKnife: (knifeId: string) => void;
  onBuyKnife: (knife: KnifeDef) => void;
  onEquipCharacter: (charId: string, team: CharacterTeamId) => void;
  onBuyCharacter: (char: CharacterSkinDef, team: CharacterTeamId) => void;
  onSetLobbyCharacterTeam: (team: CharacterTeamId) => void;
  onEquipSkin: (targetId: string, skinId: string | null) => void;
  onBuySkin: (skin: CosmeticSkinDef) => void;
  onOpenGalaxyDraw: () => void;
  onOpenEmberDragonDraw?: () => void;
  onClose: () => void;
}

const WEAPON_SUBFILTERS: { id: 'all' | WeaponCategory; labelFa: string }[] = [
  { id: 'all', labelFa: 'همه' },
  { id: 'pistol', labelFa: 'کلت' },
  { id: 'smg', labelFa: 'رگبار سبک' },
  { id: 'heavy', labelFa: 'سنگین' },
  { id: 'rifle', labelFa: 'رایفل و اسنایپر' },
];

export function EquipmentModal({
  coins,
  favoriteId,
  cosmetics,
  onSelectFavorite,
  onEquipKnife,
  onBuyKnife,
  onEquipCharacter,
  onBuyCharacter,
  onSetLobbyCharacterTeam,
  onEquipSkin,
  onBuySkin,
  onOpenGalaxyDraw,
  onOpenEmberDragonDraw,
  onClose,
}: EquipmentModalProps) {
  const [tab, setTab] = useState<EquipTab>('weapons');
  const [weaponFilter, setWeaponFilter] = useState<'all' | WeaponCategory>('all');
  const [selectedWeaponId, setSelectedWeaponId] = useState<string>(favoriteId || 'awp');
  const [selectedKnifeId, setSelectedKnifeId] = useState<string>(cosmetics.equippedKnifeId || 'knife_tactical');
  const [selectedGrenadeId, setSelectedGrenadeId] = useState<string>('he_grenade');
  const initialLobbyTeam: CharacterTeamId = cosmetics.lobbyCharacterTeam === 'red' ? 'red' : 'blue';
  const [charTeamTab, setCharTeamTab] = useState<CharacterTeamId>(initialLobbyTeam);
  const [selectedCharId, setSelectedCharId] = useState<string>(() =>
    getEquippedCharacterIdForTeam(cosmetics, initialLobbyTeam),
  );
  const [previewSkinId, setPreviewSkinId] = useState<string | null>(() => {
    const eq = getEquippedSkinForTarget(favoriteId || 'awp', cosmetics);
    return eq ? eq.id : null;
  });

  const firearmList = useMemo(() => {
    const firearms = ARSENAL.filter((i) => i.slot === 1 || i.slot === 2 || i.subType === 'taser');
    return weaponFilter === 'all' ? firearms : firearms.filter((i) => i.category === weaponFilter);
  }, [weaponFilter]);

  const grenadeList = useMemo(() => ARSENAL.filter((i) => i.subType === 'grenade'), []);

  const teamCharacters = useMemo(() => getCharacterSkinsForTeam(charTeamTab), [charTeamTab]);
  const equippedCharIdForTab = getEquippedCharacterIdForTeam(cosmetics, charTeamTab);
  const isLobbyShowcaseTeam = (cosmetics.lobbyCharacterTeam ?? 'blue') === charTeamTab;
  const charTeamLabelFa = charTeamTab === 'red' ? 'مهاجم' : 'مدافع';

  const getCharDisplayName = (c: CharacterSkinDef, team: CharacterTeamId): string => {
    if (c.id === 'char_classic') {
      return team === 'red' ? 'مهاجم کلاسیک (Punk)' : 'مدافع کلاسیک (SWAT)';
    }
    return c.nameFa;
  };

  const selectedWeapon: ArsenalItem = useMemo(
    () => firearmList.find((w) => w.id === selectedWeaponId) ?? firearmList[0] ?? ARSENAL[0],
    [firearmList, selectedWeaponId],
  );

  const selectedKnife: KnifeDef = useMemo(
    () => KNIVES.find((k) => k.id === selectedKnifeId) ?? KNIVES[0],
    [selectedKnifeId],
  );

  const selectedGrenade: ArsenalItem = useMemo(
    () => grenadeList.find((g) => g.id === selectedGrenadeId) ?? grenadeList[0],
    [grenadeList, selectedGrenadeId],
  );

  const selectedChar: CharacterSkinDef = useMemo(
    () => teamCharacters.find((c) => c.id === selectedCharId) ?? teamCharacters[0] ?? CHARACTER_SKINS[1],
    [teamCharacters, selectedCharId],
  );

  const activeTargetId =
    tab === 'weapons'
      ? selectedWeapon.id
      : tab === 'knives'
        ? selectedKnife.id
        : tab === 'grenades'
          ? selectedGrenade.id
          : selectedChar.id;

  const targetSkins = useMemo(
    () => (tab === 'characters' ? [] : getSkinsForTarget(activeTargetId)),
    [tab, activeTargetId],
  );

  const equippedSkin = tab === 'characters' ? null : getEquippedSkinForTarget(activeTargetId, cosmetics);
  const activePreviewSkin: CosmeticSkinDef | null = useMemo(() => {
    if (tab === 'characters') return null;
    if (previewSkinId) {
      const hit = targetSkins.find((s) => s.id === previewSkinId);
      if (hit) return hit;
    }
    return null;
  }, [tab, previewSkinId, targetSkins]);

  const selectTarget = (targetId: string) => {
    const eq = getEquippedSkinForTarget(targetId, cosmetics);
    setPreviewSkinId(eq ? eq.id : null);
  };

  const renderSkinStrip = (targetId: string) => {
    const equippedId = cosmetics.equippedSkins[targetId] ?? null;
    const isClassicSelected = activePreviewSkin === null;
    const isClassicEquipped = !equippedId;

    return (
      <div className="shrink-0 flex items-stretch gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setPreviewSkinId(null)}
          className={`shrink-0 min-w-[96px] text-right rounded-xl border-2 px-2.5 py-1.5 cursor-pointer transition ${
            isClassicSelected
              ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
              : 'bg-white border-[#1A1820]/30 hover:border-[#1A1820]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-black text-[#1A1820]">کلاسیک</span>
            {isClassicEquipped && (
              <span className="px-1 py-0.5 rounded bg-[#2ED573] text-white text-[8px] font-black leading-none">
                فعال
              </span>
            )}
          </div>
          <div className="text-[9px] font-bold text-[#57606F]">طراحی اصلی</div>
        </button>

        {targetSkins.map((sk) => {
          const owned = cosmetics.ownedSkinIds.includes(sk.id);
          const equipped = equippedId === sk.id;
          const selected = activePreviewSkin?.id === sk.id;
          const tier = TIER_META[sk.tier];
          return (
            <button
              key={sk.id}
              type="button"
              data-skin-id={sk.id}
              onClick={() => setPreviewSkinId(sk.id)}
              className="shrink-0 min-w-[118px] text-right rounded-xl border-2 px-2.5 py-1.5 cursor-pointer transition"
              style={{
                backgroundColor: selected ? tier.bgHex : '#FFFFFF',
                borderColor: selected ? '#1A1820' : tier.borderHex,
                boxShadow: selected ? '2px 2px 0 #1A1820' : undefined,
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="px-1.5 py-0.5 rounded text-[8px] font-black text-white leading-none"
                  style={{ backgroundColor: tier.badgeBg }}
                >
                  {tier.labelFa}
                </span>
                {equipped ? (
                  <span className="px-1 py-0.5 rounded bg-[#2ED573] text-white text-[8px] font-black leading-none">
                    فعال
                  </span>
                ) : owned ? (
                  <span className="text-[9px] font-black text-[#1E8449]">دارید</span>
                ) : sk.shopPriceCoins ? (
                  <span className="text-[9px] font-black text-[#B7791F] tabular-nums">
                    {formatCoinsFa(sk.shopPriceCoins)}
                  </span>
                ) : (
                  <span className="text-[9px] font-black text-[#6C3483]">قرعه‌کشی</span>
                )}
              </div>
              <div className="text-[11px] font-black text-[#1A1820] mt-0.5 truncate max-w-[126px]">{sk.nameFa}</div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderSkinCtaButton = (targetId: string) => {
    const equippedId = cosmetics.equippedSkins[targetId] ?? null;
    const isClassicEquipped = !equippedId;

    if (activePreviewSkin === null) {
      return (
        <button
          type="button"
          data-testid="equip-skin-btn"
          onClick={() => onEquipSkin(targetId, null)}
          className={`comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer ${
            isClassicEquipped ? 'bg-[#2ED573] text-white comic-outline-sm' : 'bg-[#4FC3F7] text-[#1A1820]'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span className="truncate">{isClassicEquipped ? 'پوسته کلاسیک فعال است' : 'تجهیز پوسته کلاسیک'}</span>
        </button>
      );
    }

    if (cosmetics.ownedSkinIds.includes(activePreviewSkin.id)) {
      const isActive = equippedSkin?.id === activePreviewSkin.id;
      return (
        <button
          type="button"
          data-testid="equip-skin-btn"
          onClick={() => onEquipSkin(targetId, activePreviewSkin.id)}
          className={`comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer ${
            isActive ? 'bg-[#2ED573] text-white comic-outline-sm' : 'bg-[#4FC3F7] text-[#1A1820]'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {isActive ? `تجهیز شده (${activePreviewSkin.nameFa})` : `تجهیز ${activePreviewSkin.nameFa}`}
          </span>
        </button>
      );
    }

    if (activePreviewSkin.shopPriceCoins) {
      const canBuy = coins >= activePreviewSkin.shopPriceCoins;
      return (
        <button
          type="button"
          data-testid="buy-skin-btn"
          disabled={!canBuy}
          onClick={() => onBuySkin(activePreviewSkin)}
          className={`comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 ${
            canBuy ? 'bg-[#FFD54F] text-[#1A1820] cursor-pointer' : 'bg-[#ECEFF1] text-[#7F8C8D] cursor-not-allowed'
          }`}
        >
          <PookehIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {canBuy
              ? `خرید و تجهیز (${formatCoinsFa(activePreviewSkin.shopPriceCoins)})`
              : `پوکه کافی نیست (${formatCoinsFa(activePreviewSkin.shopPriceCoins)})`}
          </span>
        </button>
      );
    }

    if (activePreviewSkin.drawPool === 'ember_dragon' && onOpenEmberDragonDraw) {
      return (
        <button
          type="button"
          onClick={onOpenEmberDragonDraw}
          className="comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#BF360C] text-[#FFE082] text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Flame className="w-4 h-4 text-[#FFD54F] shrink-0" />
          <span className="truncate">دریافت از قرعه‌کشی اژدهای آتشین</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onOpenGalaxyDraw}
        className="comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#6C3483] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Sparkles className="w-4 h-4 text-[#FFD54F] shrink-0" />
        <span className="truncate">دریافت از قرعه‌کشی کهکشانی</span>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/75 lg:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تجهیزات من"
        className="w-[100dvw] h-[100dvh] lg:w-[94vw] lg:max-w-6xl lg:h-[90dvh] bg-[#FFFDF2] lg:rounded-3xl lg:comic-box-lg flex flex-col overflow-hidden"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingRight: 'env(safe-area-inset-right)',
          paddingBottom: 'env(safe-area-inset-bottom)',
          paddingLeft: 'env(safe-area-inset-left)',
        }}
      >
        {/* Compact Top Header */}
        <div className="shrink-0 flex items-center justify-between px-3 sm:px-4 py-1.5 sm:py-2 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820] gap-2">
          <h2 className="text-sm sm:text-lg font-black text-[#FFD54F] truncate">تجهیزات و پوسته‌ها</h2>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="comic-box bg-[#FFD54F] text-[#1A1820] px-2 sm:px-2.5 py-0.5 rounded-xl text-[11px] sm:text-xs font-black inline-flex items-center gap-1 tabular-nums">
              <PookehIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{formatCoinsFa(coins)}</span>
            </span>
            <button
              type="button"
              aria-label="بستن"
              onClick={onClose}
              className="comic-btn w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs Strip */}
        <div className="shrink-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#EFE9D8] border-b-2 border-[#1A1820]/25 overflow-x-auto">
          <button
            type="button"
            data-equip-tab="weapons"
            onClick={() => {
              setTab('weapons');
              selectTarget(selectedWeapon.id);
            }}
            className={`comic-btn px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              tab === 'weapons' ? 'bg-[#4FC3F7] text-[#1A1820]' : 'bg-[#FFFDF2] text-[#2D3436]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>اسلحه‌ها ({toFaDigits(ARSENAL.filter((i) => i.slot === 1 || i.slot === 2 || i.subType === 'taser').length)})</span>
          </button>
          <button
            type="button"
            data-equip-tab="knives"
            onClick={() => {
              setTab('knives');
              selectTarget(selectedKnife.id);
            }}
            className={`comic-btn px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              tab === 'knives' ? 'bg-[#FF9F43] text-[#1A1820]' : 'bg-[#FFFDF2] text-[#2D3436]'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>چاقوها ({toFaDigits(KNIVES.length)})</span>
          </button>
          <button
            type="button"
            data-equip-tab="grenades"
            onClick={() => {
              setTab('grenades');
              selectTarget(selectedGrenade.id);
            }}
            className={`comic-btn px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              tab === 'grenades' ? 'bg-[#2ED573] text-white comic-outline-sm' : 'bg-[#FFFDF2] text-[#2D3436]'
            }`}
          >
            <span>نارنجک‌ها ({toFaDigits(grenadeList.length)})</span>
          </button>
          <button
            type="button"
            data-equip-tab="characters"
            onClick={() => {
              setTab('characters');
              setPreviewSkinId(null);
            }}
            className={`comic-btn px-2.5 sm:px-3 py-1 rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              tab === 'characters' ? 'bg-[#9B59B6] text-white comic-outline-sm' : 'bg-[#FFFDF2] text-[#2D3436]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>کاراکترها ({toFaDigits(CHARACTER_SKINS.length)})</span>
          </button>
        </div>

        {/* Main Responsive Landscape Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 min-[520px]:grid-cols-[0.95fr_1.15fr] gap-2 p-2 sm:p-3 overflow-hidden">
          {/* Item List Column */}
          <div className="flex flex-col min-h-0 overflow-hidden gap-1.5">
            {tab === 'weapons' && (
              <div className="shrink-0 flex items-center gap-1 overflow-x-auto pb-0.5">
                {WEAPON_SUBFILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWeaponFilter(f.id)}
                    className={`px-2 py-0.5 rounded-lg border border-[#1A1820]/50 text-[10px] sm:text-[11px] font-black whitespace-nowrap cursor-pointer ${
                      weaponFilter === f.id ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#F5F0E1] text-[#2D3436]'
                    }`}
                  >
                    {f.labelFa}
                  </button>
                ))}
              </div>
            )}

            {tab === 'characters' && (
              <div className="shrink-0 grid grid-cols-2 gap-1.5 pb-0.5">
                {(['blue', 'red'] as const).map((t) => {
                  const activeTab = charTeamTab === t;
                  const inLobby = (cosmetics.lobbyCharacterTeam ?? 'blue') === t;
                  const isRed = t === 'red';
                  return (
                    <button
                      key={t}
                      type="button"
                      data-char-team={t}
                      onClick={() => {
                        setCharTeamTab(t);
                        setSelectedCharId(getEquippedCharacterIdForTeam(cosmetics, t));
                        setPreviewSkinId(null);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border-2 text-[11px] sm:text-xs font-black flex items-center justify-between gap-1 cursor-pointer transition ${
                        activeTab
                          ? isRed
                            ? 'bg-[#D63031] text-white border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                            : 'bg-[#0984E3] text-white border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                          : 'bg-white text-[#2D3436] border-[#1A1820]/35 hover:border-[#1A1820]'
                      }`}
                    >
                      <span className="truncate">{isRed ? 'مهاجم (PUNK)' : 'مدافع (SWAT)'}</span>
                      {inLobby && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black leading-none shrink-0 ${
                            activeTab ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#2ED573] text-white'
                          }`}
                        >
                          لابی
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 min-h-0 modal-scroll overflow-y-auto grid grid-cols-2 md:grid-cols-3 gap-1.5 content-start pl-0.5">
              {tab === 'weapons' &&
                firearmList.map((item) => {
                  const active = selectedWeapon.id === item.id;
                  const isFav = item.id === favoriteId;
                  const eqSkin = getEquippedSkinForTarget(item.id, cosmetics);
                  const availSkins = getSkinsForTarget(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-equip-item={item.id}
                      onClick={() => {
                        setSelectedWeaponId(item.id);
                        selectTarget(item.id);
                      }}
                      className={`text-right rounded-xl border-2 p-1.5 sm:p-2 flex flex-col gap-0.5 cursor-pointer ${
                        active
                          ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                          : 'bg-white border-[#1A1820]/45 hover:border-[#1A1820]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <WeaponSilhouette subType={item.subType} className="w-7 h-3.5" />
                        <div className="flex items-center gap-1">
                          {eqSkin && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-[#1A1820]"
                              style={{ backgroundColor: TIER_META[eqSkin.tier].badgeBg }}
                              title={eqSkin.nameFa}
                            />
                          )}
                          {availSkins.length > 0 && !eqSkin && (
                            <span className="text-[9px] font-black text-[#6C3483]">{toFaDigits(availSkins.length)}★</span>
                          )}
                          {isFav && <Star className="w-3 h-3 fill-[#FF9F43] text-[#1A1820]" />}
                        </div>
                      </div>
                      <div className="text-[11px] font-black text-[#1A1820] truncate">{item.shortFa}</div>
                      <div className="text-[9px] font-bold text-[#57606F] truncate">
                        {eqSkin ? eqSkin.nameFa : item.codeName}
                      </div>
                    </button>
                  );
                })}

              {tab === 'knives' &&
                KNIVES.map((knife) => {
                  const active = selectedKnife.id === knife.id;
                  const owned = cosmetics.ownedKnifeIds.includes(knife.id);
                  const equipped = cosmetics.equippedKnifeId === knife.id;
                  return (
                    <button
                      key={knife.id}
                      type="button"
                      data-equip-item={knife.id}
                      onClick={() => {
                        setSelectedKnifeId(knife.id);
                        selectTarget(knife.id);
                      }}
                      className={`text-right rounded-xl border-2 p-2 flex flex-col gap-0.5 cursor-pointer ${
                        active
                          ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                          : 'bg-white border-[#1A1820]/45 hover:border-[#1A1820]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <WeaponSilhouette subType="knife" className="w-7 h-3.5" />
                        {equipped ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#2ED573] text-white text-[9px] font-black">تجهیز</span>
                        ) : owned ? (
                          <span className="text-[9px] font-black text-[#1E8449]">دارید</span>
                        ) : (
                          <span className="text-[9px] font-black text-[#B7791F] tabular-nums">
                            {formatCoinsFa(knife.unlockCoins)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-black text-[#1A1820] truncate">{knife.nameFa}</div>
                      <div className="text-[9px] font-bold text-[#57606F] truncate" dir="ltr">
                        {knife.codeName}
                      </div>
                    </button>
                  );
                })}

              {tab === 'grenades' &&
                grenadeList.map((g) => {
                  const active = selectedGrenade.id === g.id;
                  const eqSkin = getEquippedSkinForTarget(g.id, cosmetics);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      data-equip-item={g.id}
                      onClick={() => {
                        setSelectedGrenadeId(g.id);
                        selectTarget(g.id);
                      }}
                      className={`text-right rounded-xl border-2 p-2 flex flex-col gap-0.5 cursor-pointer ${
                        active
                          ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                          : 'bg-white border-[#1A1820]/45 hover:border-[#1A1820]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <WeaponSilhouette subType="grenade" className="w-5 h-5" />
                        {eqSkin && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2ED573] text-white text-[9px] font-black">پوسته</span>
                        )}
                      </div>
                      <div className="text-[11px] font-black text-[#1A1820] truncate">{g.nameFa}</div>
                      <div className="text-[9px] font-bold text-[#57606F] truncate">
                        {eqSkin ? eqSkin.nameFa : g.codeName}
                      </div>
                    </button>
                  );
                })}

              {tab === 'characters' &&
                teamCharacters.map((c) => {
                  const active = selectedChar.id === c.id;
                  const owned = cosmetics.ownedCharacterIds.includes(c.id);
                  const equipped = equippedCharIdForTab === c.id;
                  const tier = TIER_META[c.tier];
                  const displayName = getCharDisplayName(c, charTeamTab);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-equip-item={c.id}
                      onClick={() => {
                        setSelectedCharId(c.id);
                        setPreviewSkinId(null);
                      }}
                      className={`text-right rounded-xl border-2 p-2 flex flex-col gap-0.5 cursor-pointer ${
                        active
                          ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                          : 'bg-white border-[#1A1820]/45 hover:border-[#1A1820]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="px-1.5 py-0.5 rounded text-[9px] font-black text-white"
                          style={{ backgroundColor: tier.badgeBg }}
                        >
                          {tier.labelFa}
                        </span>
                        {equipped ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#2ED573] text-white text-[9px] font-black">فعال</span>
                        ) : owned ? (
                          <span className="text-[9px] font-black text-[#1E8449]">دارید</span>
                        ) : c.drawOnly ? (
                          <span className="text-[9px] font-black text-[#6C3483]">قرعه‌کشی</span>
                        ) : (
                          <span className="text-[9px] font-black text-[#B7791F] tabular-nums">
                            {formatCoinsFa(c.unlockCoins)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-black text-[#1A1820] truncate">{displayName}</div>
                      <div className="text-[9px] font-bold text-[#57606F] line-clamp-1">{c.descFa}</div>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Inspection + Auto-Fitted 3D Box + Always-Visible Pinned Footer */}
          <div className="flex flex-col min-h-0 overflow-hidden bg-[#F5F0E1] rounded-2xl border-2 border-[#1A1820] p-2 sm:p-2.5 gap-1.5">
            {tab === 'weapons' && (
              <>
                <div className="shrink-0 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-[#1A1820] truncate">
                      {selectedWeapon.nameFa}
                      {activePreviewSkin ? ` · ${activePreviewSkin.nameFa}` : ''}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-1 text-[10px] font-black tabular-nums">
                    <span className="bg-white rounded-lg border border-[#1A1820]/25 px-1.5 py-0.5 text-[#FF5252]">
                      آسیب {toFaDigits(selectedWeapon.bodyDamage)}
                    </span>
                    <span className="bg-white rounded-lg border border-[#1A1820]/25 px-1.5 py-0.5 text-[#E67E22]">
                      سر {toFaDigits(selectedWeapon.headDamage)}
                    </span>
                    <span className="bg-white rounded-lg border border-[#1A1820]/25 px-1.5 py-0.5 text-[#1E88E5]">
                      خشاب {toFaDigits(selectedWeapon.magSize)}
                    </span>
                  </div>
                </div>

                <WeaponPreview3D
                  item={selectedWeapon}
                  skin={activePreviewSkin}
                  className="flex-1 min-h-[96px] w-full"
                />

                {renderSkinStrip(selectedWeapon.id)}

                <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
                  {renderSkinCtaButton(selectedWeapon.id)}
                  <button
                    type="button"
                    aria-label="سلاح محبوب"
                    title={selectedWeapon.id === favoriteId ? 'سلاح محبوب شما' : 'انتخاب به عنوان سلاح محبوب'}
                    onClick={() => onSelectFavorite(selectedWeapon.id)}
                    className={`comic-btn min-h-[38px] px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                      selectedWeapon.id === favoriteId ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-white text-[#1A1820]'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${selectedWeapon.id === favoriteId ? 'fill-[#FF9F43]' : ''}`} />
                    <span className="hidden sm:inline">محبوب</span>
                  </button>
                </div>
              </>
            )}

            {tab === 'knives' && (
              <>
                <div className="shrink-0 flex items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-[#1A1820] truncate">
                    {selectedKnife.nameFa}
                    {activePreviewSkin ? ` · ${activePreviewSkin.nameFa}` : ''}
                  </div>
                  <div className="shrink-0 flex items-center gap-1 text-[10px] font-black tabular-nums">
                    <span className="bg-white rounded-lg border border-[#1A1820]/25 px-1.5 py-0.5 text-[#FF5252]">
                      سریع {toFaDigits(selectedKnife.slashDamage)}
                    </span>
                    <span className="bg-white rounded-lg border border-[#1A1820]/25 px-1.5 py-0.5 text-[#E67E22]">
                      سنگین {toFaDigits(selectedKnife.stabDamage)}
                    </span>
                    <span className="bg-white rounded-lg border border-[#1A1820]/25 px-1.5 py-0.5 text-[#9B59B6]">
                      پشت {toFaDigits(selectedKnife.backstabDamage)}
                    </span>
                  </div>
                </div>

                <WeaponPreview3D
                  knife={selectedKnife}
                  skin={activePreviewSkin}
                  className="flex-1 min-h-[96px] w-full"
                />

                {renderSkinStrip(selectedKnife.id)}

                <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
                  {cosmetics.ownedKnifeIds.includes(selectedKnife.id) ? (
                    <>
                      <button
                        type="button"
                        data-testid="equip-knife-btn"
                        onClick={() => onEquipKnife(selectedKnife.id)}
                        className={`comic-btn min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                          cosmetics.equippedKnifeId === selectedKnife.id
                            ? 'bg-[#2ED573] text-white comic-outline-sm'
                            : 'bg-[#FF9F43] text-[#1A1820]'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{cosmetics.equippedKnifeId === selectedKnife.id ? 'چاقو فعال' : 'تجهیز چاقو'}</span>
                      </button>
                      {renderSkinCtaButton(selectedKnife.id)}
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="buy-knife-btn"
                      disabled={coins < selectedKnife.unlockCoins}
                      onClick={() => onBuyKnife(selectedKnife)}
                      className={`comic-btn w-full min-h-[38px] py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 ${
                        coins >= selectedKnife.unlockCoins
                          ? 'bg-[#FFD54F] text-[#1A1820] cursor-pointer'
                          : 'bg-[#ECEFF1] text-[#7F8C8D] cursor-not-allowed'
                      }`}
                    >
                      <PookehIcon className="w-4 h-4 shrink-0" />
                      <span>
                        {coins >= selectedKnife.unlockCoins
                          ? `خرید چاقو (${formatCoinsFa(selectedKnife.unlockCoins)})`
                          : `پوکه کافی نیست (${formatCoinsFa(selectedKnife.unlockCoins)})`}
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}

            {tab === 'grenades' && (
              <>
                <div className="shrink-0 flex items-center justify-between gap-2">
                  <div className="text-xs sm:text-sm font-black text-[#1A1820] truncate">
                    {selectedGrenade.nameFa}
                    {activePreviewSkin ? ` · ${activePreviewSkin.nameFa}` : ''}
                  </div>
                  <div className="text-[10px] font-bold text-[#57606F]" dir="ltr">
                    {activePreviewSkin ? activePreviewSkin.codeName : selectedGrenade.codeName}
                  </div>
                </div>

                <WeaponPreview3D
                  item={selectedGrenade}
                  skin={activePreviewSkin}
                  className="flex-1 min-h-[96px] w-full"
                />

                {renderSkinStrip(selectedGrenade.id)}

                <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
                  {renderSkinCtaButton(selectedGrenade.id)}
                </div>
              </>
            )}

            {tab === 'characters' && (
              <>
                <div className="shrink-0 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-[#1A1820] truncate">
                      {getCharDisplayName(selectedChar, charTeamTab)}
                    </div>
                    <div className="text-[10px] font-bold text-[#57606F] truncate">{selectedChar.descFa}</div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-black text-white ${
                      charTeamTab === 'red' ? 'bg-[#D63031]' : 'bg-[#0984E3]'
                    }`}
                  >
                    {charTeamTab === 'red' ? 'تیم مهاجم' : 'تیم مدافع'}
                  </span>
                </div>

                <WeaponPreview3D
                  character={selectedChar}
                  previewTeam={charTeamTab}
                  className="flex-1 min-h-[110px] w-full"
                />

                <div className="shrink-0 flex items-center gap-1.5 pt-0.5">
                  {cosmetics.ownedCharacterIds.includes(selectedChar.id) ? (
                    <button
                      type="button"
                      data-testid="equip-char-btn"
                      onClick={() => onEquipCharacter(selectedChar.id, charTeamTab)}
                      className={`comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                        equippedCharIdForTab === selectedChar.id
                          ? 'bg-[#2ED573] text-white comic-outline-sm'
                          : 'bg-[#4FC3F7] text-[#1A1820]'
                      }`}
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {equippedCharIdForTab === selectedChar.id
                          ? `فعال برای ${charTeamLabelFa}`
                          : `تجهیز برای ${charTeamLabelFa}`}
                      </span>
                    </button>
                  ) : selectedChar.drawOnly ? (
                    selectedChar.id === 'char_ronin' && onOpenEmberDragonDraw ? (
                      <button
                        type="button"
                        onClick={onOpenEmberDragonDraw}
                        className="comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#BF360C] text-[#FFE082] text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Flame className="w-4 h-4 text-[#FFD54F] shrink-0" />
                        <span className="truncate">دریافت از قرعه‌کشی اژدهای آتشین</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenGalaxyDraw}
                        className="comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#6C3483] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[#FFD54F] shrink-0" />
                        <span className="truncate">دریافت از قرعه‌کشی کهکشانی</span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      data-testid="buy-char-btn"
                      disabled={coins < selectedChar.unlockCoins}
                      onClick={() => onBuyCharacter(selectedChar, charTeamTab)}
                      className={`comic-btn flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 ${
                        coins >= selectedChar.unlockCoins
                          ? 'bg-[#FFD54F] text-[#1A1820] cursor-pointer'
                          : 'bg-[#ECEFF1] text-[#7F8C8D] cursor-not-allowed'
                      }`}
                    >
                      <PookehIcon className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {coins >= selectedChar.unlockCoins
                          ? `خرید و تجهیز (${formatCoinsFa(selectedChar.unlockCoins)})`
                          : `پوکه کافی نیست (${formatCoinsFa(selectedChar.unlockCoins)})`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="lobby-char-team-btn"
                    onClick={() => onSetLobbyCharacterTeam(charTeamTab)}
                    className={`comic-btn min-h-[38px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                      isLobbyShowcaseTeam
                        ? 'bg-[#FFD54F] text-[#1A1820]'
                        : 'bg-white text-[#1A1820] hover:bg-[#FFF8E1]'
                    }`}
                    title={`نمایش ${charTeamLabelFa} در صفحه اصلی لابی`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap">
                      {isLobbyShowcaseTeam ? 'نمایش در لابی ✓' : `نمایش ${charTeamLabelFa} در لابی`}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
