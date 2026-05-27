import { useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Dice6, X } from "lucide-react";
import type { ChatMessage } from "@/types/room";
import MessageBubble from "./MessageBubble";

type Props = {
  chatList: ChatMessage[];
  chatMsg: string;
  onChatMsgChange: (v: string) => void;
  onSend: () => void;
  currentUser: { username: string };
  showToolPanel: boolean;
  onToggleToolPanel: () => void;
  currentCharacterSkills: string[];
  pendingCheckInfo: { command: string; skillValue: number; difficulty: string; bonusDice: number; penaltyDice: number } | null;
  onRollSkill: (skillName: string) => void;
  onRollDice: (expr: string) => void;
  onExecutePending: () => void;
  onDismissPending: () => void;
  onRollCheck?: (skill: string, target: number, difficulty: string, bonusDice?: number, penaltyDice?: number) => void;
  // Phase 11D: 孤注一掷
  pushableCheck?: { skill: string; difficulty: string; bonusDice: number; penaltyDice: number } | null;
  onPushRoll?: () => void;
  onDismissPushable?: () => void;
};

export default function ChatArea({
  chatList,
  chatMsg,
  onChatMsgChange,
  onSend,
  currentUser,
  showToolPanel,
  onToggleToolPanel,
  currentCharacterSkills,
  pendingCheckInfo,
  onRollSkill,
  onRollDice,
  onExecutePending,
  onRollCheck,
  pushableCheck,
  onPushRoll,
  onDismissPushable,
}: Props) {
  const chatListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [chatList]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-black/20 rounded-lg p-4 relative">
      {/* 横幅区：固定在消息列表上方，不影响输入区位置 */}
      {pendingCheckInfo && (
        <div className="flex-shrink-0 bg-[#3a9ea5]/20 border border-[#5bb8c0] p-3 text-sm text-gray-300 flex justify-between items-center rounded mb-2">
          <span className="min-w-0 mr-2">
            <Dice6 className="w-4 h-4 inline mr-2 shrink-0" />
            需要进行【{pendingCheckInfo.command}】检定
            {pendingCheckInfo.bonusDice > 0 && (
              <span className="text-green-400"> [+{pendingCheckInfo.bonusDice}奖励骰]</span>
            )}
            {pendingCheckInfo.penaltyDice > 0 && (
              <span className="text-red-400"> [+{pendingCheckInfo.penaltyDice}惩罚骰]</span>
            )}
            {pendingCheckInfo.difficulty !== "regular" && (
              <span className="text-amber-400">
                （
                {pendingCheckInfo.difficulty === "hard" ? "困难" : "极限"}）
              </span>
            )}
            {" "}(技能值 {pendingCheckInfo.skillValue})
          </span>
          <button
            className="ark-btn-primary text-xs px-3 py-1.5 shrink-0"
            onClick={onExecutePending}
          >
            立即掷骰
          </button>
        </div>
      )}

      {pushableCheck && onPushRoll && (
        <div className="flex-shrink-0 bg-red-900/30 border border-red-500/40 p-3 text-sm text-gray-300 flex justify-between items-center rounded mb-2">
          <span className="min-w-0 mr-2">
            <Dice6 className="w-4 h-4 inline mr-2 text-red-400 shrink-0" />
            【{pushableCheck.skill}】检定失败 — 是否孤注一掷？
            <span className="text-xs text-red-400/60 ml-2">
              （失败后果将更严重）
            </span>
          </span>
          <div className="flex gap-2 shrink-0">
            <button
              className="ark-btn-primary text-xs px-3 py-1.5 bg-red-700 hover:bg-red-600"
              onClick={onPushRoll}
            >
              孤注一掷
            </button>
            <button
              className="ark-btn-outline text-xs px-3 py-1.5"
              onClick={onDismissPushable}
            >
              放弃
            </button>
          </div>
        </div>
      )}

      <div ref={chatListRef} className="flex-1 overflow-y-auto min-h-0 space-y-3 px-2">
        {chatList.length === 0 ? (
          <div className="h-full flex items-center justify-center text-gray-500 text-sm">
            暂无聊天记录，开始你的跑团之旅吧~
          </div>
        ) : (
          chatList.map((item, idx) => (
            <MessageBubble
              key={idx}
              item={item}
              currentUsername={currentUser?.username}
              onRollCheck={onRollCheck}
            />
          ))
        )}
      </div>

      <div className="flex gap-2 items-stretch mt-2">
        <button
          className="ark-btn-outline flex items-center gap-1 text-sm shrink-0"
          onClick={onToggleToolPanel}
        >
          <Dice6 className="w-4 h-4" /> 工具
        </button>
        <Input
          value={chatMsg}
          onChange={(e) => onChatMsgChange(e.target.value)}
          placeholder="输入聊天内容 / 骰子表达式"
          className="flex-1 ark-input h-10 min-w-0"
          onKeyDown={(e) => e.key === "Enter" && onSend()}
        />
        <button
          onClick={onSend}
          className="ark-btn-primary flex items-center gap-1 h-10 px-5 text-sm shrink-0"
        >
          发送
        </button>
      </div>

      {/* 骰子工具面板：相对于外层容器绝对定位，不受内部 flex 布局影响 */}
      {showToolPanel && (
        <div className="absolute bottom-16 right-4 left-4 sm:left-auto sm:w-80 bg-black/95 border border-[#4deeea]/30 p-4 shadow-xl z-50 ark-card">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm font-medium text-[#5bb8c0]">
              骰子 & 技能检定
            </span>
            <button
              className="text-gray-400 hover:text-white"
              onClick={onToggleToolPanel}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2 mb-3">
            {["d100", "d20", "d10", "d6"].map((d) => (
              <button
                key={d}
                className="ark-btn-outline text-xs"
                onClick={() => {
                  onRollDice(d);
                  onToggleToolPanel();
                }}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
            {currentCharacterSkills.map((skill) => (
              <button
                key={skill}
                className="text-xs ark-btn-outline"
                onClick={() => {
                  onRollSkill(skill);
                  onToggleToolPanel();
                }}
              >
                {skill}
              </button>
            ))}
            <button
              className="text-xs ark-btn-outline"
              onClick={() => {
                onRollSkill("理智");
                onToggleToolPanel();
              }}
            >
              理智检定
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
