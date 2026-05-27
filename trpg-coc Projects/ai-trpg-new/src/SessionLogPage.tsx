import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CharacterCard } from "@/characterUtils";
import {
  FolderOpen, Target, Star, Users, BookOpen, Award, Zap, Crosshair
} from 'lucide-react';

type Milestone = {
  id: string;
  type: "mod_complete" | "big_success" | "big_fail" | "first_char" | "team_play";
  title: string;
  description: string;
  value: string;
  time: string;
};

type AchievementStats = {
  totalSessions: number;
  totalSuccess: number;
  totalBigSuccess: number;
  totalBigFail: number;
  totalCharacters: number;
  totalTeammates: number;
  completedModules: number;
};

// 从本地存储生成里程碑和统计数据
const loadAchievements = (): { stats: AchievementStats; milestones: Milestone[] } => {
  const milestones: Milestone[] = [];
  let allChars: CharacterCard[] = [];
  try {
    allChars = JSON.parse(localStorage.getItem("all_character_cards") || "[]");
  } catch {
    allChars = [];
  }

  // 按创建时间排序
  const sorted = [...allChars].sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ta - tb;
  });

  sorted.forEach((char, idx) => {
    if (idx === 0) {
      milestones.push({
        id: `first_char_${char.id}`,
        type: "first_char",
        title: "最初の调查员",
        description: `创建了第一位角色「${char.name || "?"}」`,
        value: "角色创建",
        time: char.createdAt ? new Date(char.createdAt).toLocaleString() : "未知",
      });
    } else {
      milestones.push({
        id: `char_${char.id}`,
        type: "first_char",
        title: "新调查员加入",
        description: `创建了角色「${char.name || "?"}」${char.job ? `（${char.job}）` : ""}`,
        value: char.backstory || char.story || "角色创建",
        time: char.createdAt ? new Date(char.createdAt).toLocaleString() : "未知",
      });
    }
  });

  // 如果有多个角色，添加团队里程碑
  if (allChars.length >= 2) {
    const latest = sorted[sorted.length - 1];
    const firstTime = sorted[0]?.createdAt;
    milestones.push({
      id: `team_${allChars.length}`,
      type: "team_play",
      title: `调查员团队（${allChars.length}人）`,
      description: `已创建 ${allChars.length} 位调查员，团队逐渐壮大`,
      value: `最新角色: ${latest.name || "?"}`,
      time: firstTime ? new Date(firstTime).toLocaleString() : new Date().toLocaleString(),
    });
  }

  return {
    stats: {
      totalSessions: 0,
      totalSuccess: 0,
      totalBigSuccess: 0,
      totalBigFail: 0,
      totalCharacters: allChars.length,
      totalTeammates: 0,
      completedModules: 0,
    },
    milestones: milestones.sort((a, b) => b.time.localeCompare(a.time)),
  };
};

export default function SessionLogPage() {
  const [data, setData] = useState<{ stats: AchievementStats; milestones: Milestone[] } | null>(null);

  useEffect(() => {
    setData(loadAchievements());
  }, []);

  if (!data) return null;
  const { stats, milestones } = data;

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full max-w-5xl mx-auto py-8 px-4">
          <h1 className="ark-title text-3xl text-center mb-8 flex items-center justify-center gap-2">
            <Award className="w-7 h-7" /> 探险里程碑
          </h1>

          {/* 统计面板 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <Card className="ark-card text-center">
              <CardContent className="pt-6 pb-4">
                <Users className="w-6 h-6 mx-auto text-[#5bb8c0] mb-2" />
                <div className="text-3xl font-bold text-[#e5e5e5]">{stats.totalCharacters}</div>
                <div className="text-xs text-gray-500 mt-1">角色数量</div>
              </CardContent>
            </Card>
            <Card className="ark-card text-center">
              <CardContent className="pt-6 pb-4">
                <Crosshair className="w-6 h-6 mx-auto text-green-400 mb-2" />
                <div className="text-3xl font-bold text-[#e5e5e5]">{stats.totalSuccess > 0 ? stats.totalSuccess : "—"}</div>
                <div className="text-xs text-gray-500 mt-1">检定成功</div>
              </CardContent>
            </Card>
            <Card className="ark-card text-center">
              <CardContent className="pt-6 pb-4">
                <Star className="w-6 h-6 mx-auto text-yellow-400 mb-2" />
                <div className="text-3xl font-bold text-[#e5e5e5]">{stats.totalBigSuccess > 0 ? stats.totalBigSuccess : "—"}</div>
                <div className="text-xs text-gray-500 mt-1">大成功</div>
              </CardContent>
            </Card>
            <Card className="ark-card text-center">
              <CardContent className="pt-6 pb-4">
                <Zap className="w-6 h-6 mx-auto text-purple-400 mb-2" />
                <div className="text-3xl font-bold text-[#e5e5e5]">{stats.totalBigFail > 0 ? stats.totalBigFail : "—"}</div>
                <div className="text-xs text-gray-500 mt-1">大失败</div>
              </CardContent>
            </Card>
          </div>
          <p className="text-center text-xs text-gray-600 -mt-4 mb-8">检定数据将在接入后端跑团记录后自动同步</p>

          {/* 里程碑时间线 */}
          <h2 className="ark-title text-xl mb-4 flex items-center gap-2">
            <Target className="w-5 h-5" /> 荣誉记录
          </h2>
          {milestones.length === 0 ? (
            <Card className="ark-card text-center py-16">
              <CardContent>
                <FolderOpen className="w-12 h-12 mx-auto mb-4 text-gray-600" />
                <p className="text-gray-500">暂无里程碑</p>
                <p className="text-xs text-gray-600 mt-2">创建角色并完成跑团后，荣誉将在此展示</p>
              </CardContent>
            </Card>
          ) : (
            <div className="relative pl-8 before:absolute before:left-4 before:top-2 before:bottom-2 before:w-px before:bg-gray-700">
              {milestones.map((milestone) => (
                <div key={milestone.id} className="relative mb-4 last:mb-0">
                  <div className="absolute -left-[30px] top-2 w-3 h-3 rounded-full bg-[#3a9ea5] border-2 border-black z-10" />
                  <Card className="ark-card hover:border-[#5bb8c0]/30 transition-all">
                    <CardHeader className="pb-1">
                      <div className="flex justify-between items-center flex-wrap gap-2">
                        <CardTitle className="ark-title text-base flex items-center gap-2">
                          {milestone.type === "mod_complete" && <BookOpen className="w-4 h-4" />}
                          {milestone.type === "big_success" && <Star className="w-4 h-4 text-yellow-400" />}
                          {milestone.type === "big_fail" && <Zap className="w-4 h-4 text-purple-400" />}
                          {milestone.type === "first_char" && <Users className="w-4 h-4" />}
                          {milestone.type === "team_play" && <Users className="w-4 h-4" />}
                          {milestone.title}
                        </CardTitle>
                        <span className="text-xs text-gray-500">{milestone.time}</span>
                      </div>
                    </CardHeader>
                    <CardContent className="text-sm text-gray-400">
                      <p>{milestone.description}</p>
                      <p className="text-xs text-[#5bb8c0] mt-1 font-mono">{milestone.value}</p>
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}