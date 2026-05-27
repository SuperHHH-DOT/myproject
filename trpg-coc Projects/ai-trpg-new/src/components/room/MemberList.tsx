import { useState } from "react";
import { Users } from "lucide-react";
import type { RoomInfo, CharBattleState } from "@/types/room";

type Props = {
  roomInfo: RoomInfo;
  currentUser: { username: string };
  isOwner: boolean;
  battleStateMap: Record<string, CharBattleState>;
  onViewChar: (username: string) => void;
  onKick: (username: string) => void;
  onAttack: (username: string) => void;
  onShowCharCreation: () => void;
  hasCharacter: boolean;
};

export default function MemberList({
  roomInfo,
  currentUser,
  isOwner,
  battleStateMap,
  onViewChar,
  onKick,
  onAttack,
  onShowCharCreation,
  hasCharacter,
}: Props) {
  const [hoveredUser, setHoveredUser] = useState<string | null>(null);
  const [hoverPos, setHoverPos] = useState({ top: 0, left: 0 });

  return (
    <div className="ark-card p-4">
      <div className="flex justify-between items-center mb-3 border-b border-gray-700 pb-2">
        <h3 className="font-semibold text-sm text-[#5bb8c0] flex items-center gap-1">
          <Users className="w-4 h-4" /> 房间成员
        </h3>
        {!hasCharacter && (
          <button
            className="ark-btn-primary text-xs py-1 px-2"
            onClick={onShowCharCreation}
          >
            创建角色
          </button>
        )}
      </div>
      <div className="space-y-1 max-h-48 overflow-y-auto">
        {roomInfo.members.map((name, idx) => (
          <div
            key={idx}
            className="flex justify-between items-center py-1.5 border-b border-gray-800 group relative"
            onMouseEnter={(e) => {
              setHoveredUser(name);
              setHoverPos({
                top: e.currentTarget.getBoundingClientRect().bottom,
                left: e.currentTarget.getBoundingClientRect().left,
              });
            }}
            onMouseLeave={() => setHoveredUser(null)}
          >
            <span
              className="cursor-pointer hover:text-[#5bb8c0] text-xs text-gray-300"
              onClick={() => onViewChar(name)}
            >
              {name}
              {name === roomInfo.creator && (
                <span className="text-red-400 text-xs ml-1">房主</span>
              )}
              {name === currentUser?.username && (
                <span className="text-[#5bb8c0] text-xs ml-1">自己</span>
              )}
            </span>
            <div className="flex gap-1">
              <button
                className="ark-btn-outline text-xs px-1.5 py-0.5"
                onClick={() => onViewChar(name)}
              >
                查看
              </button>
              {isOwner && name !== roomInfo.creator && (
                <button
                  className="ark-btn-outline text-xs px-1.5 py-0.5 text-red-400"
                  onClick={() => onKick(name)}
                >
                  踢出
                </button>
              )}
              {roomInfo.status === "playing" &&
                name !== currentUser?.username && (
                  <button
                    className="ark-btn-primary text-xs px-1.5 py-0.5"
                    onClick={() => onAttack(name)}
                  >
                    攻击
                  </button>
                )}
            </div>
          </div>
        ))}
      </div>

      {/* 悬停预览 */}
      {hoveredUser && battleStateMap[hoveredUser] && (
        <div
          className="fixed z-40 w-64 bg-black/90 border border-[#5bb8c0]/50 p-2 text-xs text-gray-300 shadow-xl ark-card"
          style={{ top: hoverPos.top + 8, left: hoverPos.left }}
        >
          <p className="font-bold text-[#5bb8c0]">{hoveredUser}</p>
          <p>
            HP：{battleStateMap[hoveredUser].hp}/
            {battleStateMap[hoveredUser].maxHp || 10}
          </p>
          <p>
            SAN：{battleStateMap[hoveredUser].san}/
            {battleStateMap[hoveredUser].maxSan || 50}
          </p>
          {/* Phase 11C: 理智状态 */}
          {battleStateMap[hoveredUser].insanityState > 0 && (
            <p className={
              battleStateMap[hoveredUser].insanityState === 1 ? "text-red-400" :
              battleStateMap[hoveredUser].insanityState === 2 ? "text-purple-400" :
              "text-gray-400"
            }>
              {battleStateMap[hoveredUser].insanityState === 1 && "疯狂发作中"}
              {battleStateMap[hoveredUser].insanityState === 2 && "临时疯狂"}
              {battleStateMap[hoveredUser].insanityState === 3 && "长期疯狂"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
