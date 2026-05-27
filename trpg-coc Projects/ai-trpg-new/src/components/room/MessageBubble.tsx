import { Dice6, MessageCircle } from "lucide-react";
import type { ChatMessage } from "@/types/room";

export default function MessageBubble({
  item,
  currentUsername,
  onRollCheck,
}: {
  item: ChatMessage;
  currentUsername: string;
  onRollCheck?: (skill: string, target: number, difficulty: string, bonusDice?: number, penaltyDice?: number) => void;
}) {
  const isKpMessage = item.sender === "kp";
  const isNpcMessage = item.sender === "npc" && !!item.npcDialogue;
  const isCurrentUserMsg = item.sender === currentUsername;
  const isSystemMsg = item.message.includes("【系统】");

  // Phase E: 结构化检定卡片
  const isCheckRequest = !!item.checkRequest;

  const isDiceMsg =
    isKpMessage &&
    (item.message.includes("KP群骰") ||
      item.message.includes("【技能检定】") ||
      item.message.includes("【理智损失】") ||
      item.message.includes("【伤害】") ||
      item.message.includes("【行动顺序】") ||
      item.message.includes("【治疗】") ||
      item.message.includes("【增益】") ||
      item.message.includes("【减益】") ||
      item.message.includes("【状态】"));

  let bubbleClass =
    "px-3 py-2 rounded-lg shadow-md max-w-[80%] text-sm whitespace-pre-wrap";
  let alignClass = "flex";

  if (isCurrentUserMsg) {
    alignClass = "flex justify-end mb-3";
    bubbleClass += " bg-cyan-700/70 text-white rounded-tr-none";
  } else if (isCheckRequest) {
    alignClass = "flex justify-start mb-3";
    bubbleClass += " bg-amber-900/70 border border-amber-500/50 text-amber-100 rounded-tl-none";
  } else if (isNpcMessage) {
    alignClass = "flex justify-start mb-3";
    bubbleClass += " bg-stone-800/90 border border-amber-700/50 text-amber-100 italic rounded-tl-none font-serif";
  } else if (isDiceMsg) {
    alignClass = "flex justify-start mb-3";
    bubbleClass += " bg-cyan-800/60 text-white rounded-tl-none";
  } else if (isKpMessage) {
    alignClass = "flex justify-start mb-3";
    bubbleClass += " bg-cyan-900/80 text-cyan-100 rounded-tl-none";
  } else if (isSystemMsg) {
    alignClass = "flex justify-center mb-3";
    bubbleClass += " bg-slate-700 text-cyan-300 px-4 py-1 rounded-full text-xs";
  } else {
    alignClass = "flex justify-start mb-3";
    bubbleClass += " bg-cyan-900/40 text-gray-200 rounded-tl-none";
  }

  let roleTag = "";
  if (isKpMessage) roleTag = "[KP] ";
  else if (isNpcMessage) roleTag = "[NPC] ";
  else if (isCurrentUserMsg) roleTag = "[我] ";

  return (
    <div className={`${alignClass} animate-fade-in-up`}>
      {!isSystemMsg ? (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-400">
            {roleTag}
            {item.nickname}
          </span>
          {/* Phase E: 结构化检定卡片 */}
          {isCheckRequest && item.checkRequest ? (
            <div className={bubbleClass}>
              <div className="flex items-center gap-2 mb-1">
                <Dice6 className="w-4 h-4 text-amber-400" />
                <span className="font-medium text-amber-400">检定请求</span>
                {/* Phase 11B: 奖励/惩罚骰标记 */}
                {item.checkRequest.bonus_dice > 0 && (
                  <span className="text-xs bg-green-800/60 text-green-300 px-1.5 py-0.5 rounded">
                    +{item.checkRequest.bonus_dice}奖励骰
                  </span>
                )}
                {item.checkRequest.penalty_dice > 0 && (
                  <span className="text-xs bg-red-800/60 text-red-300 px-1.5 py-0.5 rounded">
                    +{item.checkRequest.penalty_dice}惩罚骰
                  </span>
                )}
              </div>
              <p>
                <span className="text-amber-300">{item.checkRequest.skill}</span>
                {" "}检定（目标{" "}
                <span className="text-amber-300">{item.checkRequest.target}</span>）
              </p>
              {item.checkRequest.reason && (
                <p className="text-xs text-amber-400/60 mt-1">
                  原因：{item.checkRequest.reason}
                </p>
              )}
              {onRollCheck && (
                <button
                  className="mt-2 ark-btn-primary text-xs py-1 px-3 flex items-center gap-1"
                  onClick={() =>
                    onRollCheck(
                      item.checkRequest!.skill,
                      item.checkRequest!.target,
                      item.checkRequest!.difficulty,
                      item.checkRequest!.bonus_dice,
                      item.checkRequest!.penalty_dice
                    )
                  }
                >
                  <Dice6 className="w-3 h-3" /> 掷骰
                </button>
              )}
            </div>
          ) : isNpcMessage && item.npcDialogue ? (
            /* Phase 11A: NPC 对话气泡 */
            <div className={bubbleClass}>
              <div className="flex items-center gap-2 mb-1">
                <MessageCircle className="w-4 h-4 text-amber-500" />
                <span className="font-medium text-amber-400 font-serif">
                  {item.npcDialogue.npc_name}
                </span>
                <span className="text-xs text-amber-600/60 italic">
                  {item.npcDialogue.emotion === "friendly" ? "友好" :
                   item.npcDialogue.emotion === "nervous" ? "紧张" :
                   item.npcDialogue.emotion === "hostile" ? "敌意" :
                   item.npcDialogue.emotion === "scared" ? "恐惧" :
                   item.npcDialogue.emotion === "mysterious" ? "神秘" : ""}
                </span>
              </div>
              <p className="leading-relaxed">"{item.npcDialogue.text}"</p>
              {item.npcDialogue.target && item.npcDialogue.target !== "all" && (
                <p className="text-xs text-amber-600/40 mt-1">
                  对 {item.npcDialogue.target} 说
                </p>
              )}
            </div>
          ) : (
            <div className={bubbleClass}>{item.message}</div>
          )}
          <span className="text-[10px] text-gray-500 mt-1">{item.time}</span>
        </div>
      ) : (
        <div className={bubbleClass}>{item.message}</div>
      )}
    </div>
  );
}
