import { Input } from "@/components/ui/input";
import { ArrowUp, ArrowDown, X } from "lucide-react";
import type { TurnOrderItem } from "@/types/room";

type Props = {
  turnOrderList: TurnOrderItem[];
  nowTurnIndex: number;
  autoTurnTime: number;
  autoTurnRunning: boolean;
  onAutoTurnTimeChange: (v: number) => void;
  onStartAutoTurn: () => void;
  onStopAutoTurn: () => void;
  onNextTurn: () => void;
  onMoveUp: (idx: number) => void;
  onMoveDown: (idx: number) => void;
  onRemove: (idx: number) => void;
  onAddAll: () => void;
  onSortByDex: () => void;
  onSortByPow: () => void;
  onClear: () => void;
};

export default function TurnOrderPanel({
  turnOrderList,
  nowTurnIndex,
  autoTurnTime,
  autoTurnRunning,
  onAutoTurnTimeChange,
  onStartAutoTurn,
  onStopAutoTurn,
  onNextTurn,
  onMoveUp,
  onMoveDown,
  onRemove,
  onAddAll,
  onSortByDex,
  onSortByPow,
  onClear,
}: Props) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs text-gray-400">行动顺序</h4>
        <div className="flex gap-1">
          <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={onAddAll}>
            全员入序
          </button>
          <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={onSortByDex}>
            敏捷
          </button>
          <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={onSortByPow}>
            意志
          </button>
          <button className="ark-btn-outline text-xs px-2 py-0.5 text-red-400" onClick={onClear}>
            清空
          </button>
        </div>
      </div>

      {turnOrderList.length > 0 && nowTurnIndex >= 0 && (
        <div className="mb-2 p-2 bg-[#3a9ea5]/20 border border-[#3a9ea5]/50 text-center text-sm rounded">
          <span className="text-gray-300">当前：</span>
          <span className="font-bold text-[#5bb8c0]">
            {turnOrderList[nowTurnIndex]?.username}
          </span>
          <span className="text-gray-500 ml-2">
            ({nowTurnIndex + 1}/{turnOrderList.length})
          </span>
        </div>
      )}

      <div className="max-h-36 overflow-y-auto space-y-1">
        {turnOrderList.map((item, idx) => (
          <div
            key={idx}
            className={`flex items-center justify-between p-1 rounded text-xs ${
              nowTurnIndex === idx
                ? "bg-[#3a9ea5]/30 border border-[#5bb8c0] font-bold text-white"
                : "bg-black/30 text-gray-300"
            }`}
          >
            <span>
              {idx + 1}. {item.username} ({item.dex})
            </span>
            <div className="flex gap-1">
              <button className="ark-btn-outline w-5 h-5 p-0" onClick={() => onMoveUp(idx)}>
                <ArrowUp className="w-3 h-3" />
              </button>
              <button className="ark-btn-outline w-5 h-5 p-0" onClick={() => onMoveDown(idx)}>
                <ArrowDown className="w-3 h-3" />
              </button>
              <button className="ark-btn-outline w-5 h-5 p-0 text-red-400" onClick={() => onRemove(idx)}>
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 mt-2">
        <Input
          type="number"
          value={autoTurnTime}
          onChange={(e) => onAutoTurnTimeChange(Number(e.target.value))}
          className="w-14 h-6 text-xs ark-input"
          placeholder="秒"
        />
        <button
          className="flex-1 ark-btn-primary text-xs py-1.5"
          onClick={onStartAutoTurn}
          disabled={autoTurnRunning}
        >
          自动
        </button>
        <button
          className="ark-btn-outline text-xs py-1.5"
          onClick={onStopAutoTurn}
        >
          停止
        </button>
      </div>

      {turnOrderList.length > 0 && (
        <button className="w-full ark-btn-primary text-xs py-1.5 mt-2" onClick={onNextTurn}>
          下一顺位
        </button>
      )}
    </div>
  );
}
