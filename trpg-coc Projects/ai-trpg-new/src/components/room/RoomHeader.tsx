import { Play, Pause, Trash2, LogOut, Settings, MapPin } from "lucide-react";
import type { RoomInfo } from "@/types/room";

type Props = {
  roomInfo: RoomInfo;
  isOwner: boolean;
  onSwitchStatus: () => void;
  onDisband: () => void;
  onQuit: () => void;
  onToggleSettings: () => void;
  // Phase 11E: 场景氛围
  sceneTags?: string[];
  sceneLocation?: string;
};

const TAG_STYLES: Record<string, string> = {
  horror: "bg-red-900/60 text-red-300 border-red-600/40",
  combat: "bg-orange-900/60 text-orange-300 border-orange-600/40",
  investigation: "bg-blue-900/60 text-blue-300 border-blue-600/40",
  safe_zone: "bg-green-900/60 text-green-300 border-green-600/40",
  stealth: "bg-purple-900/60 text-purple-300 border-purple-600/40",
  chase: "bg-yellow-900/60 text-yellow-300 border-yellow-600/40",
  ritual: "bg-pink-900/60 text-pink-300 border-pink-600/40",
};

const TAG_LABELS: Record<string, string> = {
  horror: "恐怖",
  combat: "战斗",
  investigation: "调查",
  safe_zone: "安全区",
  stealth: "潜行",
  chase: "追逐",
  ritual: "仪式",
};

export default function RoomHeader({
  roomInfo,
  isOwner,
  onSwitchStatus,
  onDisband,
  onQuit,
  onToggleSettings,
  sceneTags,
  sceneLocation,
}: Props) {
  return (
    <div className="ark-card mb-4 flex flex-col gap-2 p-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="ark-title text-xl mb-1">{roomInfo.roomName}</h2>
          <p className="text-sm text-gray-400">
            房间号：{roomInfo.roomId} &nbsp;|&nbsp;
            状态：{roomInfo.status === "waiting" ? "▪ 等待开局" : "● 游戏进行中"}{" "}
            &nbsp;|&nbsp; 剧本：{roomInfo.scriptName || "未选择"} &nbsp;|&nbsp;
            房主：{roomInfo.creator} &nbsp;|&nbsp; 人数：
            {roomInfo.members.length}/{roomInfo.maxPlayers}
          </p>
        </div>
        <div className="flex gap-2">
          {isOwner && (
            <>
              <button
                className="ark-btn-primary text-sm py-1.5 px-3"
                onClick={onSwitchStatus}
              >
                {roomInfo.status === "waiting" ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
                {roomInfo.status === "waiting" ? "开始对局" : "结束对局"}
              </button>
              <button
                className="ark-btn-outline text-sm py-1.5 px-3 text-red-400"
                onClick={onDisband}
              >
                <Trash2 className="w-4 h-4" /> 解散
              </button>
            </>
          )}
          <button
            className="ark-btn-outline text-sm py-1.5 px-3"
            onClick={onQuit}
          >
            <LogOut className="w-4 h-4" /> 退出
          </button>
          <button
            className="ark-btn-outline text-sm py-1.5 px-3"
            onClick={onToggleSettings}
          >
            <Settings className="w-4 h-4" /> 设置
          </button>
        </div>
      </div>

      {/* Phase 11E: 场景氛围指示器 */}
      {(sceneTags && sceneTags.length > 0) || sceneLocation ? (
        <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-[#c9a96e]/20">
          {sceneLocation && (
            <span className="flex items-center gap-1 text-xs text-gray-400">
              <MapPin className="w-3 h-3 text-[#c9a96e]" />
              {sceneLocation}
            </span>
          )}
          {sceneTags && sceneTags.map((tag) => {
            const style = TAG_STYLES[tag] || "bg-gray-800 text-gray-400 border-gray-600";
            const label = TAG_LABELS[tag] || tag;
            return (
              <span
                key={tag}
                className={`text-[10px] px-2 py-0.5 rounded-full border ${style} font-medium`}
              >
                {label}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
