type Props = {
  hpBonus: number;
  armor: number;
  damageDice: string;
  strBonus: number;
  dexBonus: number;
};

export default function EquipmentBonusesBadge({
  hpBonus,
  armor,
  damageDice,
  strBonus,
  dexBonus,
}: Props) {
  const hasBonus =
    hpBonus > 0 || armor > 0 || !!damageDice || strBonus > 0 || dexBonus > 0;
  if (!hasBonus) return null;

  return (
    <>
      {hpBonus > 0 && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-900/30 text-red-400">
          HP+{hpBonus}
        </span>
      )}
      {armor > 0 && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-900/30 text-blue-400">
          护甲+{armor}
        </span>
      )}
      {damageDice && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-900/30 text-orange-400">
          伤害{damageDice}
        </span>
      )}
      {strBonus > 0 && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-900/30 text-green-400">
          STR+{strBonus}
        </span>
      )}
      {dexBonus > 0 && (
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-900/30 text-purple-400">
          DEX+{dexBonus}
        </span>
      )}
    </>
  );
}
