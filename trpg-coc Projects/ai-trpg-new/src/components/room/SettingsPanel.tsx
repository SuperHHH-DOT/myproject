import { X } from "lucide-react";

type Props = {
  diceAnimationEnabled: boolean;
  onToggleDiceAnimation: () => void;
  onClose: () => void;
};

export default function SettingsPanel({
  diceAnimationEnabled,
  onToggleDiceAnimation,
  onClose,
}: Props) {
  return (
    <div className="fixed top-20 right-4 bg-black/90 border border-[#4deeea]/30 p-4 shadow-xl z-50 w-64 ark-card">
      <div className="flex justify-between items-center mb-3">
        <h4 className="text-[#5bb8c0] font-medium">设置</h4>
        <button className="text-gray-400 hover:text-white" onClick={onClose}>
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex items-center justify-between text-sm text-gray-300">
        <span>骰子动画</span>
        <button
          onClick={onToggleDiceAnimation}
          className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
            diceAnimationEnabled ? "bg-[#3a9ea5]" : "bg-gray-600"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              diceAnimationEnabled ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>
    </div>
  );
}
