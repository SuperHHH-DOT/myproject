import { useState } from "react";
import AccordionSection, { type Section } from "@/components/AccordionSection";
import { BookOpen, Target, Sword, Heart, Timer } from "lucide-react";

const RULES: Section[] = [
  {
    id: "skills",
    title: "技能判据",
    icon: <Target className="w-5 h-5" />,
    content: [
      "常规成功：掷骰结果 ≤ 技能值",
      "困难成功：掷骰结果 ≤ 技能值的一半",
      "极难成功：掷骰结果 ≤ 技能值的五分之一",
      "大成功：掷骰结果为 01",
      "大失败：掷骰结果为 100（当技能值 < 50）或 96-100（当技能值 ≥ 50）",
      "对抗检定：双方掷骰，成功等级高者胜；同为常规成功则比较掷骰结果（越低越好）",
    ],
  },
  {
    id: "combat",
    title: "战斗规则",
    icon: <Sword className="w-5 h-5" />,
    content: [
      "战斗轮：每轮所有角色各行动一次，顺序由敏捷（DEX）决定",
      "攻击：近战 = 格斗技能，远程 = 射击技能",
      "伤害计算：根据武器或徒手伤害骰，投掷后扣除对方 HP",
      "闪避/反击：可以在被攻击时选择闪避（使用闪避技能）或反击（格斗对格斗）",
      "重伤：当 HP 降低到 0 时，角色进入重伤状态，每回合需进行 CON 检定以避免死亡",
      "意志鼓舞：消耗 1 点意志（POW）可以重投一次失败的检定",
    ],
  },
  {
    id: "sanity",
    title: "理智规则",
    icon: <Heart className="w-5 h-5" />,
    content: [
      "SAN 值 = 意志（POW）",
      "理智损失：遭遇恐怖事物时 KP 可要求进行 SAN 检定，失败则扣除指定理智",
      "短期疯狂：一次性损失 5 点或更多 SAN，可能触发短期疯狂（如逃跑、僵直等）",
      "长期疯狂：SAN 降低到 0 或经历重大创伤，可能触发长期疯狂",
      "理智恢复：通过心理治疗、完成模组目标或时间流逝可恢复少量 SAN",
    ],
  },
  {
    id: "chase",
    title: "追逐规则",
    icon: <Timer className="w-5 h-5" />,
    content: [
      "移动速度（MOV）：基础 8，根据 DEX 和 STR/SIZ 关系微调",
      "追逐回合：双方进行 CON 或 DEX 检定，成功者前进一档",
      "障碍物：跳跃、攀爬等使用对应技能（如跳跃、攀爬）",
      "速度对抗：可用驾驶技能代替自身速度（车辆追逐）",
    ],
  },
];

export default function RulebookPage() {
  const [activeSection, setActiveSection] = useState<string | null>(null);

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full max-w-2xl mx-auto py-8 px-4">
          <h1 className="ark-title text-3xl text-center mb-8 flex items-center justify-center gap-2">
            <BookOpen className="w-7 h-7" /> COC 7th 规则速查
          </h1>

          <div className="space-y-4">
            {RULES.map((section) => (
              <AccordionSection
                key={section.id}
                section={section}
                isOpen={activeSection === section.id}
                onToggle={(id) => setActiveSection(prev => prev === id ? null : id)}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
