import { useState } from "react";
import AccordionSection, { type Section } from "@/components/AccordionSection";
import {
  BookOpen, Users, Dice6, UserPlus, Target
} from "lucide-react";

const GUIDES: Section[] = [
  {
    id: "what-is-trpg",
    title: "什么是 TRPG？",
    icon: <BookOpen className="w-5 h-5" />,
    content: [
      "TRPG（桌面角色扮演游戏）是一种由玩家扮演角色、共同讲述故事的互动游戏。",
      "一位玩家担任主持人（KP/DM），负责描述场景、控制非玩家角色、推动剧情；其他玩家扮演调查员或冒险者，通过对话和掷骰来决定行动结果。",
      "本平台支持 COC（克苏鲁的呼唤）和 D&D（龙与地下城）两大规则系统。",
    ],
  },
  {
    id: "create-character",
    title: "如何创建角色",
    icon: <UserPlus className="w-5 h-5" />,
    content: [
      "进入「角色编辑器」页面，填写角色姓名、年龄、性别等基本信息。",
      "选择职业（如侦探、医生等），分配属性点（总和 460 点）或使用骰子投掷生成。",
      "应用年龄规则修正，分配职业技能点和兴趣技能点（不超过技能上限 99%）。",
      "添加装备和背景故事，点击「完成创建」保存角色卡。",
      "你可以在「角色库」中查看、编辑或删除已创建的角色。",
    ],
  },
  {
    id: "join-room",
    title: "如何加入跑团房间",
    icon: <Users className="w-5 h-5" />,
    content: [
      "在「房间列表」页面，浏览公开房间或通过房间号加入私密房间。",
      "点击「创建房间」可新建一个跑团房间，设置规则、人数和剧本。",
      "进入房间后，在聊天框发送消息开始游戏。可以使用骰子指令（如 d100）进行检定。",
      "KP（主持人）可通过 KP 控制台发布剧情公告、管理玩家状态。",
    ],
  },
  {
    id: "dice-basics",
    title: "骰子与检定基础",
    icon: <Dice6 className="w-5 h-5" />,
    content: [
      "常用骰子指令：d100、d20、d10、d6，也可以写 3d6+2 等复合表达式。",
      "技能检定：输入「格斗检定」「侦查检定」等，系统会自动获取你的技能值并进行检定。",
      "大成功：d100 结果为 01；大失败：d100 结果为 100（或根据技能值调整）。",
      "检定结果会自动显示在聊天区，其他玩家和 KP 都能看到。",
    ],
  },
  {
    id: "tips",
    title: "小贴士",
    icon: <Target className="w-5 h-5" />,
    content: [
      "你可以在「规则速查」页面快速查阅 COC 7th 核心规则。",
      "角色立绘由职业自动决定，不同职业拥有独特的专属立绘，无需手动选择。",
      "在房间内部，你可以通过左侧面板管理 HP/SAN、行动顺序和增益状态。",
      "如果遇到问题，请联系管理员或加入社区讨论。",
    ],
  },
];

export default function GuidePage() {
  const [activeSection, setActiveSection] = useState<string | null>(null);

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full max-w-2xl mx-auto py-8 px-4">
          <h1 className="ark-title text-3xl text-center mb-8 flex items-center justify-center gap-2">
            <BookOpen className="w-7 h-7" /> 新手引导
          </h1>

          <div className="space-y-4">
            {GUIDES.map((section) => (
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
