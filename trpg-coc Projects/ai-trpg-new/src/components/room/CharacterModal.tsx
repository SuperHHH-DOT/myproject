import { X } from "lucide-react";
import type { CharacterCard, SkillEntry } from "@/characterUtils";

type Props = {
  character: CharacterCard;
  onClose: () => void;
};

export default function CharacterModal({ character, onClose }: Props) {
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="ark-card max-w-lg w-full p-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-bold text-[#5bb8c0]">
            角色卡 - {character.name}
          </h3>
          <button className="text-gray-400 hover:text-white" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="text-gray-300 text-sm space-y-2 max-h-[60vh] overflow-y-auto">
          <p>玩家：{character.owner}</p>
          <p>职业：{character.job || "无职业"}</p>
          <p>年龄：{character.age} | 性别：{character.sex}</p>
          <p>力量 STR：{character.str}</p>
          <p>体质 CON：{character.con}</p>
          <p>体型 SIZ：{character.siz}</p>
          <p>敏捷 DEX：{character.dex}</p>
          <p>魅力 CHA：{character.cha}</p>
          <p>意志 POW：{character.pow}</p>
          <p>智力 INT：{character.int}</p>
          <p>教育 EDU：{character.edu}</p>
          <p>幸运 Luck：{character.luck}</p>
          {(character.baseSkills?.length ?? 0) > 0 && (
            <div className="border-t border-gray-700 pt-2 mt-2">
              <p className="font-semibold">基础技能：</p>
              <div className="grid grid-cols-2 gap-1">
                {character.baseSkills?.map((skill: SkillEntry, idx: number) => (
                  <p key={idx} className="text-xs">
                    {skill.name || "技能"}：{skill.value || 0}
                  </p>
                ))}
              </div>
            </div>
          )}
          {(character.customSkills?.length ?? 0) > 0 && (
            <div className="border-t border-gray-700 pt-2 mt-2">
              <p className="font-semibold">自定义技能：</p>
              <div className="grid grid-cols-2 gap-1">
                {character.customSkills?.map((skill: SkillEntry, idx: number) => (
                  <p key={idx} className="text-xs">
                    {skill.name || "技能"}：{skill.value || 0}
                  </p>
                ))}
              </div>
            </div>
          )}
          <p className="whitespace-pre-wrap border-t border-gray-700 pt-2 mt-2">
            {character.backstory || character.story || "暂无背景故事"}
          </p>
          <p>备注：{character.note || "无备注"}</p>
        </div>
      </div>
    </div>
  );
}
