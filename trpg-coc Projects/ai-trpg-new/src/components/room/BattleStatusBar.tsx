import { Input } from "@/components/ui/input";
import type { CharBattleState } from "@/types/room";

type Props = {
  myState: CharBattleState;
  maxHp: number;
  maxSan: number;
  equipmentBonuses: {
    hpBonus: number;
    armor: number;
    damageDice: string;
    strBonus: number;
    dexBonus: number;
  };
  onChangeHp: (delta: number) => void;
  onChangeSan: (delta: number) => void;
  onSetFullHp: () => void;
  onSetFullSan: () => void;
  onBuffChange: (v: string) => void;
  onDebuffChange: (v: string) => void;
  onInit: () => void;
  onReset: () => void;
};

export default function BattleStatusBar({
  myState,
  maxHp,
  maxSan,
  equipmentBonuses,
  onChangeHp,
  onChangeSan,
  onSetFullHp,
  onSetFullSan,
  onBuffChange,
  onDebuffChange,
  onInit,
  onReset,
}: Props) {
  const hpPct = maxHp > 0 ? Math.min(100, (myState.hp / maxHp) * 100) : 0;
  const sanPct = maxSan > 0 ? Math.min(100, (myState.san / maxSan) * 100) : 0;

  // Phase 11E: HP 颜色 — 绿→黄→橙→红
  const hpColor =
    hpPct <= 20 ? "bg-gradient-to-r from-red-700 to-red-500" :
    hpPct <= 50 ? "bg-gradient-to-r from-orange-600 to-amber-500" :
    "bg-gradient-to-r from-emerald-600 to-green-500";
  // Phase 11E: SAN 颜色 — 绿→黄→红→紫(疯狂)
  const sanColor =
    myState.insanityState >= 2 ? "bg-gradient-to-r from-purple-800 to-purple-500 animate-pulse" :
    myState.insanityState === 1 ? "bg-gradient-to-r from-red-700 to-red-400" :
    sanPct <= 20 ? "bg-gradient-to-r from-red-600 to-orange-500" :
    sanPct <= 50 ? "bg-gradient-to-r from-amber-500 to-yellow-400" :
    "bg-gradient-to-r from-emerald-600 to-teal-500";

  const hasEquipmentBonus =
    equipmentBonuses.hpBonus > 0 ||
    equipmentBonuses.armor > 0 ||
    equipmentBonuses.damageDice ||
    equipmentBonuses.strBonus > 0 ||
    equipmentBonuses.dexBonus > 0;

  return (
    <div>
      <h4 className="text-xs text-gray-400 mb-2">我的状态</h4>

      {hasEquipmentBonus && (
        <div className="flex flex-wrap gap-1 mb-2 text-[10px]">
          {equipmentBonuses.hpBonus > 0 && (
            <span className="text-green-400 px-1">HP+{equipmentBonuses.hpBonus}</span>
          )}
          {equipmentBonuses.armor > 0 && (
            <span className="text-blue-400 px-1">护甲+{equipmentBonuses.armor}</span>
          )}
          {equipmentBonuses.damageDice && (
            <span className="text-orange-400 px-1">
              伤害{equipmentBonuses.damageDice}
            </span>
          )}
          {equipmentBonuses.strBonus > 0 && (
            <span className="text-yellow-400 px-1">STR+{equipmentBonuses.strBonus}</span>
          )}
          {equipmentBonuses.dexBonus > 0 && (
            <span className="text-purple-400 px-1">DEX+{equipmentBonuses.dexBonus}</span>
          )}
        </div>
      )}

      <div className="space-y-3">
        {/* HP 条 */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-400 font-medium">HP</span>
            <span className="text-xs text-white tabular-nums">
              {myState.hp}<span className="text-gray-500">/{maxHp}</span>
              {equipmentBonuses.hpBonus > 0 && (
                <span className="text-green-400 ml-1">+{equipmentBonuses.hpBonus}</span>
              )}
            </span>
          </div>
          <div className="h-3 bg-gray-800 rounded-full overflow-hidden border border-gray-700">
            <div
              className={`h-full rounded-full transition-all duration-500 ${hpColor}`}
              style={{ width: `${Math.max(hpPct, 0)}%` }}
            />
          </div>
        </div>
        {/* SAN 条 */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-400 font-medium">SAN</span>
            <span className="text-xs text-white tabular-nums">
              {myState.san}<span className="text-gray-500">/{maxSan}</span>
            </span>
          </div>
          <div className={`h-3 rounded-full overflow-hidden border transition-all duration-500 ${
            myState.insanityState >= 2 ? "border-purple-600" :
            myState.insanityState === 1 ? "border-red-600 animate-pulse" :
            "border-gray-700"
          } bg-gray-800`}>
            <div
              className={`h-full rounded-full transition-all duration-700 ${sanColor}`}
              style={{ width: `${Math.max(sanPct, 0)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Phase 11C: 理智状态指示器 */}
      {myState.insanityState > 0 && (
        <div className={`mt-2 p-2 rounded text-xs font-medium ${
          myState.insanityState === 1 ? "bg-red-900/60 border border-red-500/50 text-red-300" :
          myState.insanityState === 2 ? "bg-purple-900/60 border border-purple-500/50 text-purple-300" :
          "bg-gray-800 border border-gray-600 text-gray-300"
        }`}>
          {myState.insanityState === 1 && "疯狂发作中 — 需要智力检定"}
          {myState.insanityState === 2 && "临时疯狂 — 持续 1d10 小时"}
          {myState.insanityState === 3 && "长期疯狂 — SAN 归零"}
          {myState.sanLossThisScene > 0 && (
            <span className="ml-2 text-red-400/60">
              (场景损失: {myState.sanLossThisScene})
            </span>
          )}
        </div>
      )}

      <div className="flex gap-1 mt-2 flex-wrap">
        <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={() => onChangeHp(-5)}>HP-5</button>
        <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={() => onChangeHp(-1)}>HP-1</button>
        <button className="ark-btn-primary text-xs px-2 py-0.5" onClick={() => onChangeHp(1)}>HP+1</button>
        <button className="ark-btn-primary text-xs px-2 py-0.5" onClick={() => onChangeHp(5)}>HP+5</button>
        <button className="ark-btn-outline text-xs px-2 py-0.5 text-red-400" onClick={() => onChangeSan(-5)}>SAN-5</button>
        <button className="ark-btn-outline text-xs px-2 py-0.5 text-red-400" onClick={() => onChangeSan(-1)}>SAN-1</button>
        <button className="ark-btn-primary text-xs px-2 py-0.5" onClick={() => onChangeSan(1)}>SAN+1</button>
        <button className="ark-btn-primary text-xs px-2 py-0.5" onClick={() => onChangeSan(5)}>SAN+5</button>
        <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={onSetFullHp}>满血</button>
        <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={onSetFullSan}>满SAN</button>
      </div>

      <div className="flex gap-2 mt-2">
        <Input
          placeholder="增益"
          className="h-6 text-xs ark-input flex-1"
          value={myState.tempBuff || ""}
          onChange={(e) => onBuffChange(e.target.value)}
        />
        <Input
          placeholder="异常"
          className="h-6 text-xs ark-input flex-1"
          value={myState.tempDebuff || ""}
          onChange={(e) => onDebuffChange(e.target.value)}
        />
      </div>

      <div className="flex gap-2 mt-2">
        <button className="flex-1 ark-btn-primary text-xs py-1.5" onClick={onInit}>
          初始化
        </button>
        <button className="flex-1 ark-btn-outline text-xs py-1.5" onClick={onReset}>
          重置
        </button>
      </div>
    </div>
  );
}
