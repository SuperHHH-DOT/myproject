import { X, BarChart2 } from "lucide-react";
import type { ChatMessage } from "@/types/room";

type Props = {
  chatList: ChatMessage[];
  onClose: () => void;
};

type PlayerStats = {
  totalRolls: number;
  bigSuccess: number;
  bigFail: number;
  damageDealt: number;
  damageTaken: number;
  sanLoss: number;
};

function calculateStats(chatList: ChatMessage[]): Record<string, PlayerStats> {
  const stats: Record<string, PlayerStats> = {};

  const ensure = (player: string) => {
    if (!stats[player]) {
      stats[player] = {
        totalRolls: 0, bigSuccess: 0, bigFail: 0,
        damageDealt: 0, damageTaken: 0, sanLoss: 0,
      };
    }
  };

  chatList.forEach((msg) => {
    const text = msg.message;
    const sender = msg.sender;
    if (sender === "system") return;

    // 战斗攻击: ⚔️ attacker 攻击 target，造成 X 点伤害
    const attackMatch = text.match(/⚔️\s*(.+?)\s*攻击\s*(.+?)\s*[，,]\s*造成\s*(\d+)\s*点伤害/);
    if (attackMatch) {
      const attacker = attackMatch[1];
      const target = attackMatch[2];
      const damage = parseInt(attackMatch[3]);
      ensure(attacker);
      ensure(target);
      stats[attacker].damageDealt += damage;
      stats[target].damageTaken += damage;
      return;
    }

    // 技能检定
    const rollMatch = text.match(/【(.+?)】投掷/);
    const checkMatch = text.match(/【(.+?)检定】/);
    const player = rollMatch?.[1] || checkMatch?.[1] || sender;
    ensure(player);

    if (rollMatch || checkMatch) {
      stats[player].totalRolls++;
      if (text.includes("大成功")) stats[player].bigSuccess++;
      if (text.includes("大失败")) stats[player].bigFail++;
    }

    // 理智损失: 扣除X点理智（后端 apply_damage_or_san_loss 发出的替换消息）
    const sanMatch = text.match(/扣除(\d+)点理智/);
    if (sanMatch) {
      stats[player].sanLoss += parseInt(sanMatch[1]);
    }

    // 非战斗伤害: 造成X点伤害（后端伤害骰子发出的替换消息）
    const dmgMatch = text.match(/造成(\d+)点伤害/);
    if (dmgMatch) {
      stats[player].damageDealt += parseInt(dmgMatch[1]);
    }
  });
  return stats;
}

export default function PostGameStats({ chatList, onClose }: Props) {
  const stats = calculateStats(chatList);

  return (
    <div
      className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="ark-card max-w-lg w-full p-6 max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h2 className="ark-title text-xl flex items-center gap-2">
            <BarChart2 className="w-5 h-5" /> 战后统计
          </h2>
          <button className="text-gray-400 hover:text-white" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>
        {Object.keys(stats).length === 0 ? (
          <p className="text-gray-500 text-center py-8">
            暂无数据，先进行一些检定吧
          </p>
        ) : (
          <div className="space-y-6">
            {Object.entries(stats).map(([player, s]) => (
              <div key={player} className="border-b border-gray-700 pb-4 last:border-none">
                <h3 className="text-lg font-bold text-[#5bb8c0] mb-2">{player}</h3>
                <div className="grid grid-cols-2 gap-2 text-sm text-gray-300">
                  <div>检定次数：<span className="text-white font-mono">{s.totalRolls}</span></div>
                  <div>大成功：<span className="text-yellow-400 font-mono">{s.bigSuccess}</span></div>
                  <div>大失败：<span className="text-purple-400 font-mono">{s.bigFail}</span></div>
                  <div>造成伤害：<span className="text-red-400 font-mono">{s.damageDealt}</span></div>
                  <div>理智损失：<span className="text-blue-400 font-mono">{s.sanLoss}</span></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
