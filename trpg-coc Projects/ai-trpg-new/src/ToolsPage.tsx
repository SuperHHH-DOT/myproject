import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dice6, BookOpen, RefreshCw } from 'lucide-react';
import { useDiceSystem } from "@/hooks/useDiceSystem";

const NPC_NAMES = [
  "哈罗德·布卢姆", "爱丽丝·韦恩", "爱德华·普赖斯", "玛格丽特·霍尔",
  "托马斯·卡特", "埃莉诺·格雷", "威廉·布莱克", "凯瑟琳·怀特",
  "查尔斯·米勒", "伊丽莎白·格林", "罗伯特·布朗", "维多利亚·亚当斯",
  "菲利普·特纳", "夏洛特·科林斯", "塞缪尔·海因茨", "莉迪亚·克劳福德",
];

const FEAR_MANIFESTATIONS = [
  "突然尖叫并疯狂逃窜", "僵在原地，无法动弹", "语无伦次地喃喃自语",
  "歇斯底里地大笑", "跪地求饶，不顾一切", "攻击离自己最近的人",
  "试图躲藏到最近的遮蔽物后", "闭上眼睛，拒绝面对现实",
  "重复某个无意义的动作（如转圈）", "陷入短暂的紧张性木僵（昏迷）",
];

const getRandomItem = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

export default function ToolsPage() {
  const [diceResult, setDiceResult] = useState<string | null>(null);
  const [npcName, setNpcName] = useState<string | null>(null);
  const [fear, setFear] = useState<string | null>(null);
  const { rollDice } = useDiceSystem();

  const handleRollDice = (expr: string) => {
    const result = rollDice(expr);
    setDiceResult(result || "无效表达式");
  };

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full max-w-4xl mx-auto py-8 px-4">
          <h1 className="ark-title text-3xl text-center mb-8 flex items-center justify-center gap-2">
            <Dice6 className="w-7 h-7" /> 辅助工具
          </h1>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 骰子模拟器 */}
            <Card className="ark-card">
              <CardHeader>
                <CardTitle className="ark-title text-lg flex items-center gap-2"><Dice6 className="w-5 h-5" />骰子模拟器</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {["d100", "d20", "d10", "d6", "3d6", "2d10+5"].map(expr => (
                    <button key={expr} className="ark-btn-primary text-sm" onClick={() => handleRollDice(expr)}>
                      {expr}
                    </button>
                  ))}
                </div>
                <button className="w-full ark-btn-outline text-sm flex items-center justify-center gap-1" onClick={() => setDiceResult(null)}>
                  <RefreshCw className="w-3 h-3" /> 清除结果
                </button>
                {diceResult && (
                  <div className="bg-black/30 border border-gray-700 p-3 text-sm text-[#5bb8c0] font-mono text-center">
                    {diceResult}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* COC 随机表 */}
            <Card className="ark-card">
              <CardHeader>
                <CardTitle className="ark-title text-lg flex items-center gap-2"><BookOpen className="w-5 h-5" />COC 随机表</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm text-gray-400">随机 NPC 姓名</span>
                    <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={() => setNpcName(getRandomItem(NPC_NAMES))}>
                      生成
                    </button>
                  </div>
                  {npcName && (
                    <div className="bg-black/30 border border-gray-700 p-3 text-sm text-[#e5e5e5] text-center">
                      {npcName}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm text-gray-400">疯狂表现（恐惧）</span>
                    <button className="ark-btn-outline text-xs px-2 py-0.5" onClick={() => setFear(getRandomItem(FEAR_MANIFESTATIONS))}>
                      生成
                    </button>
                  </div>
                  {fear && (
                    <div className="bg-black/30 border border-gray-700 p-3 text-sm text-[#e5e5e5] text-center">
                      {fear}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}