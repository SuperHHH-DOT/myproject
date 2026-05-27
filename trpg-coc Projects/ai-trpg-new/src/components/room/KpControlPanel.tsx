import { useState, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Crown, BookOpen, Upload } from "lucide-react";
import { showToast } from "@/components/Toast";
import { extractTextFromFile } from "@/services/fileParser";

type Props = {
  kpPlotMsg: string;
  onKpPlotMsgChange: (v: string) => void;
  onSendPlot: () => void;
  onRollAllDice: () => void;
  onBatchSan: (amount: number) => void;
  onResetAll: () => void;
  onForceSwitchStatus: () => void;
  moduleText: string;
  onModuleTextChange: (v: string) => void;
  onUploadModule: () => void;
  kpNote: string;
  onKpNoteChange: (v: string) => void;
  roomInfo: { members: string[] };
  onKpOperate: (username: string, field: "hp" | "san", num: number) => void;
};

export default function KpControlPanel({
  kpPlotMsg,
  onKpPlotMsgChange,
  onSendPlot,
  onRollAllDice,
  onBatchSan,
  onResetAll,
  onForceSwitchStatus,
  moduleText,
  onModuleTextChange,
  onUploadModule,
  kpNote,
  onKpNoteChange,
  roomInfo,
  onKpOperate,
}: Props) {
  const [showPanel, setShowPanel] = useState(true);
  const [showSingleOperate, setShowSingleOperate] = useState(false);
  const [targetUser, setTargetUser] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await extractTextFromFile(file);
      if (text) {
        onModuleTextChange(text);
        showToast("模组文本已提取，请点击上传", "success");
      }
    } catch {
      showToast("文件解析失败", "error");
    }
  };

  const requireTarget = (fn: () => void) => () => {
    if (!targetUser) {
      showToast("请先选择目标玩家", "error");
      return;
    }
    fn();
  };

  return (
    <div className="ark-card p-4">
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-semibold text-sm text-[#5bb8c0] flex items-center gap-1">
          <Crown className="w-4 h-4" /> KP 控制台
        </h3>
        <button
          className="text-xs text-gray-400 hover:text-white"
          onClick={() => setShowPanel(!showPanel)}
        >
          {showPanel ? "收起" : "展开"}
        </button>
      </div>
      {showPanel && (
        <div className="space-y-3">
          <Input
            placeholder="输入全局剧情文案"
            value={kpPlotMsg}
            onChange={(e) => onKpPlotMsgChange(e.target.value)}
            className="h-7 text-xs ark-input"
          />
          <button
            className="w-full ark-btn-primary text-xs py-1.5"
            onClick={onSendPlot}
          >
            发布剧情公告
          </button>
          <button
            className="w-full ark-btn-primary text-xs py-1.5"
            onClick={onRollAllDice}
          >
            全员一键群骰d100
          </button>
          <div className="grid grid-cols-2 gap-1">
            <button
              className="ark-btn-outline text-xs text-red-400 py-1.5"
              onClick={() => onBatchSan(-5)}
            >
              -5 理智
            </button>
            <button
              className="ark-btn-outline text-xs text-red-400 py-1.5"
              onClick={() => onBatchSan(-10)}
            >
              -10 理智
            </button>
            <button
              className="ark-btn-primary text-xs py-1.5"
              onClick={() => onBatchSan(5)}
            >
              +5 理智
            </button>
            <button
              className="ark-btn-primary text-xs py-1.5"
              onClick={() => onBatchSan(10)}
            >
              +10 理智
            </button>
          </div>
          <button
            className="w-full ark-btn-outline text-xs py-1.5"
            onClick={onResetAll}
          >
            一键重置全员状态
          </button>
          <button
            className="w-full ark-btn-primary text-xs py-1.5"
            onClick={onForceSwitchStatus}
          >
            KP强制启停对局
          </button>

          <div className="border-t border-gray-700 pt-2">
            <h4 className="text-xs text-[#5bb8c0] mb-1 flex items-center gap-1">
              <BookOpen className="w-3 h-3" /> 模组背景
            </h4>
            <Textarea
              placeholder="输入模组背景文本"
              value={moduleText}
              onChange={(e) => onModuleTextChange(e.target.value)}
              rows={3}
              className="text-xs ark-input"
            />
            <button
              className="w-full ark-btn-primary text-xs py-1.5 mt-1"
              onClick={onUploadModule}
            >
              上传模组背景
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.pdf"
              className="hidden"
              onChange={handleFileUpload}
            />
            <button
              className="w-full ark-btn-outline text-xs py-1.5 flex items-center justify-center gap-1"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3 h-3" /> 从文件导入模组
            </button>
          </div>

          <button
            className="w-full ark-btn-outline text-xs py-1.5"
            onClick={() => setShowSingleOperate(!showSingleOperate)}
          >
            {showSingleOperate ? "关闭单人调控" : "开启单人状态调控"}
          </button>
          {showSingleOperate && (
            <div className="space-y-2 border border-gray-700 p-2 rounded">
              <select
                className="w-full text-xs bg-black/30 border border-gray-600 text-gray-300 p-1.5 rounded"
                value={targetUser}
                onChange={(e) => setTargetUser(e.target.value)}
              >
                <option value="">选择玩家</option>
                {roomInfo?.members.map((u: string) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1">
                <button
                  className="ark-btn-outline text-xs text-red-400 py-1.5"
                  onClick={requireTarget(() => onKpOperate(targetUser, "hp", -5))}
                >
                  HP-5
                </button>
                <button
                  className="ark-btn-primary text-xs py-1.5"
                  onClick={requireTarget(() => onKpOperate(targetUser, "hp", 5))}
                >
                  HP+5
                </button>
                <button
                  className="ark-btn-outline text-xs text-purple-400 py-1.5"
                  onClick={requireTarget(() => onKpOperate(targetUser, "san", -5))}
                >
                  SAN-5
                </button>
                <button
                  className="ark-btn-primary text-xs py-1.5"
                  onClick={requireTarget(() => onKpOperate(targetUser, "san", 5))}
                >
                  SAN+5
                </button>
              </div>
            </div>
          )}
          <Textarea
            placeholder="KP私人笔记"
            value={kpNote}
            onChange={(e) => onKpNoteChange(e.target.value)}
            className="h-10 text-xs ark-input"
          />
        </div>
      )}
    </div>
  );
}
