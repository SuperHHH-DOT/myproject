import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCharacterCardByOwner, deleteCharacterCard } from "./characterUtils";
import EquipmentBonusesBadge from "@/components/EquipmentBonusesBadge";
import type { CharacterCard } from "./characterUtils";
import { getJobPortrait } from "@/data/portraits";
import {
  Shield, Users, Trash2, Edit2, Plus, BookOpen, Target,
  ChevronRight
} from 'lucide-react';

export default function NewFeaturePage() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<{ username: string } | null>(null);
  const [characterList, setCharacterList] = useState<CharacterCard[]>([]);
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterCard | null>(null);
  const [skillPage, setSkillPage] = useState(0);

  // 加载用户数据
  useEffect(() => {
    const user = localStorage.getItem("currentUser");
    if (!user) {
      navigate("/login");
      return;
    }
    const parsedUser = JSON.parse(user);
    setCurrentUser(parsedUser);
    loadCharacterList(parsedUser.username);
  }, [navigate]);

  const loadCharacterList = (username: string) => {
    const result = getCharacterCardByOwner(username, true);
    const list = Array.isArray(result) ? result : [];
    setCharacterList(list);
    if (list.length > 0) {
      setSelectedCharacter(list[0]);
    }
  };

  const handleDeleteCharacter = (id: string) => {
    if (!confirm("确定要删除这个角色卡吗？此操作不可恢复！")) return;
    deleteCharacterCard(id);
    loadCharacterList(currentUser!.username);
    setSelectedCharacter(null);
  };

  const handleEditCharacter = (char: CharacterCard) => {
    const tempData = {
      id: char.id,
      name: char.name,
      age: parseInt(char.age) || 20,
      gender: char.sex || "",
      selectedJob: { name: char.job || "无职业", bonus: {} },
      story: char.story || "",
      customJobInput: "",
      confirmedCustomJobName: char.confirmedCustomJobName || char.job || "",
      str: char.str,
      con: char.con,
      dex: char.dex,
      int: char.int,
      pow: char.pow,
      cha: char.cha,
      siz: char.siz,
      edu: char.edu,
      luck: char.luck,
      baseSkills: char.baseSkills || [],
      customSkillName: "",
      customSkills: char.customSkills || [],
      equipName: "",
      equipCount: 1,
      equipDesc: "",
      equipmentList: char.equipmentList || []
    };
    localStorage.setItem("character_draft", JSON.stringify(tempData));
    navigate("/create");
  };

  const getDerivedAttributes = (char: CharacterCard | null) => {
    if (!char) return null;
    const str = Number(char.str) || 0;
    const con = Number(char.con) || 0;
    const dex = Number(char.dex) || 0;
    const pow = Number(char.pow) || 0;
    const siz = Number(char.siz) || 0;

    const hp = Math.ceil((con + siz) / 10);
    const san = pow;
    const mp = pow;
    const totalStrSiz = str + siz;
    let db = "";
    let build = 0;
    if (totalStrSiz <= 64) { db = "-2"; build = -2; }
    else if (totalStrSiz <= 84) { db = "-1"; build = -1; }
    else if (totalStrSiz <= 124) { db = "0"; build = 0; }
    else if (totalStrSiz <= 164) { db = "+1d4"; build = 1; }
    else if (totalStrSiz <= 204) { db = "+1d6"; build = 2; }
    else { db = "+2d6"; build = 3; }
    
    let mov = 8;
    if (dex < str && dex < siz) mov = 7;
    if (dex > str && dex > siz) mov = 9;

    return { hp, san, mp, db, build, mov };
  };

  const getSkillRating = (val: number): string => {
    if (val <= 5) return 'F-';
    if (val <= 10) return 'F';
    if (val <= 15) return 'F+';
    if (val <= 20) return 'E-';
    if (val <= 25) return 'E';
    if (val <= 30) return 'E+';
    if (val <= 35) return 'D-';
    if (val <= 40) return 'D';
    if (val <= 45) return 'D+';
    if (val <= 50) return 'C-';
    if (val <= 55) return 'C';
    if (val <= 60) return 'C+';
    if (val <= 65) return 'B-';
    if (val <= 70) return 'B';
    if (val <= 75) return 'B+';
    if (val <= 80) return 'A-';
    if (val <= 85) return 'A';
    if (val <= 90) return 'A+';
    if (val <= 95) return 'S';
    return 'S+';
  };

  const getJobDisplay = (char: CharacterCard) => {
    if (!char) return "无";
    if (char.confirmedCustomJobName && char.confirmedCustomJobName.trim()) {
      return char.confirmedCustomJobName.trim();
    }
    const job = (char.job || "").trim();
    if (!job || job === "无职业") return "无";
    return job;
  };

  if (!currentUser) return null;
  const derived = getDerivedAttributes(selectedCharacter);

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full py-6 px-4">
          <div className="max-w-6xl mx-auto">
            <h1 className="ark-title text-3xl text-center mb-6 flex items-center justify-center gap-2">
              <BookOpen className="w-7 h-7" /> COC 7th 角色卡面板
            </h1>

            <div className="flex flex-col md:flex-row gap-6">
              {/* 左侧角色列表 */}
              <div className="w-full md:w-96 flex-shrink-0">
                <Card className="ark-card sticky top-6 overflow-visible">
                  <CardHeader>
                    <div className="flex justify-between items-center">
                      <CardTitle className="ark-title text-lg flex items-center gap-1"><Users className="w-4 h-4" />我的角色</CardTitle>
                      <button className="ark-btn-primary text-sm flex items-center gap-1" onClick={() => {
                        localStorage.removeItem("character_draft");
                        navigate("/create");
                      }}>
                        <Plus className="w-4 h-4" /> 新建角色
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="overflow-visible">
                    {characterList.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-6 flex flex-col items-center gap-2">
                        <Users className="w-8 h-8 opacity-40" />
                        暂无角色，创建后将显示于此
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {characterList.map((char, idx) => {
                          const splitPercent = 40;
                          return (
                            <div
                              key={char.id}
                              className={`group relative h-16 rounded-lg cursor-pointer transition-all border list-item-animate overflow-hidden ${
                                selectedCharacter?.id === char.id
                                  ? "bg-transparent border-[#5bb8c0]/50"
                                  : "border-transparent hover:border-gray-700"
                              }`}
                              style={{ animationDelay: `${idx * 0.03}s` }}
                              onClick={() => setSelectedCharacter(char)}
                            >
                              {/* 左侧斜边区域（头像） */}
                              <div
                                className="absolute top-0 left-0 h-full bg-[#1a1a2e] z-10 flex items-center justify-center"
                                style={{
                                  width: '100%',
                                  clipPath: `polygon(0 0, ${100 - splitPercent}% 0, ${splitPercent}% 100%, 0 100%)`,
                                }}
                              >
                                <div className="relative w-full h-full">
                                  <img src={getJobPortrait(char.job)} alt="" className="w-full h-full object-cover" />
                                </div>
                              </div>
                              {/* 右侧文字区域 */}
                              <div
                                className="absolute top-0 right-0 h-full flex flex-col items-end justify-center pr-4 pl-6 bg-black/70 z-20"
                                style={{
                                  width: '100%',
                                  clipPath: `polygon(${100 - splitPercent}% 0, 100% 0, 100% 100%, ${splitPercent}% 100%)`,
                                }}
                              >
                                <div className="text-right w-full min-w-0">
                                  <div className="text-sm font-medium text-[#e5e5e5] truncate max-w-[220px] group-hover:max-w-none group-hover:overflow-visible group-hover:whitespace-nowrap group-hover:bg-black/90 group-hover:px-2 group-hover:py-1 group-hover:rounded transition-all">
                                    {char.name}
                                  </div>
                                  <div className="text-xs text-gray-500 mt-0.5">
                                    {new Date(char.createdAt).toLocaleDateString()}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5bb8c0]/60 z-30" />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {localStorage.getItem("character_draft") && (
                      <div className="p-3 rounded-lg bg-[#3a9ea5]/10 border border-[#5bb8c0]/30 mt-4">
                        <div className="font-medium text-[#5bb8c0] text-sm flex items-center gap-1">
                          <Edit2 className="w-3 h-3" />
                          {JSON.parse(localStorage.getItem("character_draft") || "{}").name || "未命名角色"} (未保存)
                        </div>
                        <div className="text-xs text-gray-400 mt-1">
                          点击继续编辑
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* 右侧角色详情 */}
              <div className="flex-1 space-y-4">
                {selectedCharacter ? (
                  <>
                    <Card className="ark-card flex flex-col relative max-w-3xl" style={{ clipPath: "none" }}>
                      <div className="absolute top-3 left-4 text-[10px] text-gray-500 z-10">
                        FILE No.{characterList.findIndex(c => c.id === selectedCharacter.id) + 1 || "?"}
                      </div>
                      <div className="absolute top-3 right-4 text-[10px] text-gray-500 z-10">
                        PAGE 1/1
                      </div>

                      <div className="flex flex-col md:flex-row gap-4 p-4 pt-8 items-stretch">
                        <div className="flex-shrink-0 flex flex-col items-center w-40" style={{ height: "500px" }}>
                          <div
                            className="w-full h-full bg-[#3a9ea5]/10 border-t border-l border-r border-[#5bb8c0]/30 flex items-center justify-center relative overflow-hidden"
                            style={{ clipPath: "polygon(0 0, 100% 0, 100% 88%, 50% 100%, 0 100%)" }}
                          >
                            <img
                              src={getJobPortrait(selectedCharacter.job)}
                              alt="avatar"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="text-[10px] text-gray-500 mt-1">STATUS</div>
                        </div>

                        <div className="flex-1 space-y-3 pt-1">
                          <h1 className="text-2xl font-bold tracking-wider text-[#e5e5e5]">{selectedCharacter.name}</h1>
                          <div className="text-sm text-[#e5e5e5] flex items-center gap-2">
                            <span className="text-gray-400">[</span>
                            <span>{selectedCharacter.sex || "?"}</span>
                            <span className="text-gray-400">|</span>
                            <span>{selectedCharacter.age || "?"} 岁</span>
                            <span className="text-gray-400">|</span>
                            <span className="text-[#5bb8c0]">{getJobDisplay(selectedCharacter)}</span>
                            <span className="text-gray-400">]</span>
                          </div>
                          {selectedCharacter.story && (
                            <div className="text-xs text-gray-400 italic border-t border-gray-700 pt-3 mt-2">
                              “{selectedCharacter.story.slice(0, 80)}{selectedCharacter.story.length > 80 ? '...' : ''}”
                            </div>
                          )}

                          {/* 技能表 */}
                          {(!!selectedCharacter.baseSkills?.length || !!selectedCharacter.customSkills?.length) && (
                            <div className="border-t border-gray-600 pt-3 mt-2">
                              <h3 className="text-sm font-bold text-[#5bb8c0] mb-3 flex items-center gap-1"><Target className="w-4 h-4" /> 技能表</h3>
                              {(() => {
                                const allSkills = [
                                  ...(selectedCharacter.baseSkills || []).map(s => ({ name: s.name, value: (s.initial || 0) + (s.jobAllocated || 0) + (s.hobbyAllocated || 0) })),
                                  ...(selectedCharacter.customSkills || []).map(s => ({ name: s.name, value: (s.initial || 0) + (s.jobAllocated || 0) + (s.hobbyAllocated || 0) }))
                                ].sort((a, b) => b.value - a.value);
                                const itemsPerPage = 6;
                                const totalPages = Math.ceil(allSkills.length / itemsPerPage);
                                const pagedSkills = allSkills.slice(skillPage * itemsPerPage, (skillPage + 1) * itemsPerPage);
                                return (
                                  <>
                                    <div className="grid grid-cols-2 gap-x-2 gap-y-2">
                                      {pagedSkills.map((skill, idx) => (
                                        <div key={idx} className="flex items-center gap-2 group pr-2">
                                          <span className="text-lg font-bold text-gray-300 truncate max-w-[40%]">{skill.name}</span>
                                          <div className="relative w-50 text-right flex-shrink-0">
                                            <span className="text-6xl font-bold text-[#5bb8c0] font-mono cursor-help group-hover:opacity-0 transition-opacity">{getSkillRating(skill.value)}</span>
                                            <span className="absolute inset-0 text-6xl font-bold text-[#5bb8c0] font-mono cursor-help opacity-0 group-hover:opacity-100 transition-opacity text-right">{skill.value}</span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                    {totalPages > 1 && (
                                      <div className="flex justify-end gap-1 mt-2">
                                        <button className="w-6 h-6 flex items-center justify-center text-xs text-gray-400 hover:text-[#5bb8c0] disabled:opacity-30 transition-colors border border-[#5bb8c0]/30" disabled={skillPage === 0} onClick={() => setSkillPage(p => p - 1)}>&lt;</button>
                                        <button className="w-6 h-6 flex items-center justify-center text-xs text-gray-400 hover:text-[#5bb8c0] disabled:opacity-30 transition-colors border border-[#5bb8c0]/30" disabled={skillPage === totalPages - 1} onClick={() => setSkillPage(p => p + 1)}>&gt;</button>
                                      </div>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 能力表 */}
                      <div className="border-t border-gray-600 p-4 flex flex-col flex-1">
                        <div className="flex gap-4 flex-1">
                          <div className="flex-shrink-0 flex flex-col justify-start pt-9" style={{ writingMode: "vertical-rl", textOrientation: "mixed" }}>
                            <span className="text-2xl font-bold tracking-widest text-[#5bb8c0]">能力表</span>
                            <span className="text-[8px] text-gray-500 mt-8">最大值为100时的比例</span>
                          </div>
                          <div className="flex-shrink-0 w-16 flex flex-col gap-4">
                            <div className="h-4 mb-1"></div>
                            <span className="text-sm text-gray-400 h-4 flex items-center">HP</span>
                            <span className="text-sm text-gray-400 h-4 flex items-center">SAN</span>
                            <span className="text-sm text-gray-400 h-4 flex items-center">MP</span>
                            <span className="text-sm text-gray-400 h-4 flex items-center">DB</span>
                            <span className="text-sm text-gray-400 h-4 flex items-center">体格</span>
                            <span className="text-sm text-gray-400 h-4 flex items-center">速度</span>
                          </div>
                          <div className="flex-1 flex flex-col gap-4">
                            <div className="flex justify-between text-[10px] text-gray-500 h-4 items-center mb-1">
                              <span>0</span><span>50</span><span>100</span>
                            </div>
                            {[
                              { label: "HP", value: derived?.hp ?? 0 },
                              { label: "SAN", value: derived?.san ?? 0 },
                              { label: "MP", value: derived?.mp ?? 0 },
                              { label: "DB", value: parseInt(derived?.db || "0"), isSpecial: true },
                              { label: "体格", value: derived?.build ?? 0, isSpecial: true },
                              { label: "速度", value: derived?.mov ?? 8 },
                            ].map((stat, idx) => {
                              const isNegative = stat.isSpecial && stat.value < 0;
                              const absVal = Math.abs(stat.value);
                              let pct = 0;
                              if (stat.isSpecial && isNegative) {
                                pct = stat.label === "DB" ? Math.min(100, absVal * 50) : Math.min(100, (absVal / 2) * 100);
                              } else if (stat.isSpecial && !isNegative) {
                                pct = stat.label === "DB" ? Math.min(100, stat.value * 20) : Math.min(100, ((stat.value + 2) / 5) * 100);
                              } else {
                                pct = Math.min(100, (stat.value / 99) * 100);
                              }
                              pct = Math.max(pct, 4);
                              return (
                                <div key={idx} className="flex items-center gap-3 h-4">
                                  <div className="flex-1 h-full bg-transparent relative overflow-hidden">
                                    {isNegative ? (
                                      <div className="absolute left-0 top-0 h-full" style={{ width: `${pct}%`, background: `repeating-linear-gradient(-45deg, rgba(200,200,200,0.8) 0px, rgba(200,200,200,0.8) 2px, transparent 2px, transparent 5px)` }}></div>
                                    ) : (
                                      <div className="absolute left-0 top-0 h-full" style={{ width: `${pct}%`, background: "#3a9ea5" }}></div>
                                    )}
                                  </div>
                                  <span className="text-xs font-mono text-white w-10 text-right">{stat.isSpecial ? (stat.value > 0 ? `+${stat.value}` : stat.value) : stat.value}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </Card>

                    {/* 装备列表 */}
                    <Card className="ark-card">
                      <CardHeader className="pb-2">
                        <CardTitle className="ark-title text-lg flex items-center gap-1"><Shield className="w-5 h-5" />装备列表</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {selectedCharacter.equipmentList?.length ? (
  <div className="space-y-2">
    {selectedCharacter.equipmentList.map((e, idx) => (
      <div key={idx} className="p-2 bg-black/30 rounded-lg flex justify-between list-item-animate" style={{ animationDelay: `${idx * 0.02}s` }}>
        <div>
          <span className="text-[#e5e5e5] text-sm">{e.name}</span>
          <span className="text-[#5bb8c0]/80 font-mono text-sm ml-1">×{e.count}</span>
          <div className="flex flex-wrap gap-1 mt-1">
            <EquipmentBonusesBadge
              hpBonus={e.hpBonus}
              armor={e.armor}
              damageDice={e.damageDice}
              strBonus={e.strBonus}
              dexBonus={e.dexBonus}
            />
          </div>
        </div>
      </div>
    ))}
  </div>
) : (
  <p className="text-center text-gray-500">暂无装备</p>
)}
                      </CardContent>
                    </Card>

                    {/* 按钮组 */}
                    <div className="flex gap-4 justify-center">
                      <button className="ark-btn-primary flex items-center gap-1" onClick={() => handleEditCharacter(selectedCharacter)}>
                        <Edit2 className="w-4 h-4" /> 编辑角色
                      </button>
                      <button className="ark-btn-outline flex items-center gap-1 text-red-400" onClick={() => handleDeleteCharacter(selectedCharacter.id)}>
                        <Trash2 className="w-4 h-4" /> 删除角色
                      </button>
                    </div>
                  </>
                ) : (
                  <Card className="ark-card h-96 flex items-center justify-center">
                    <div className="text-center text-gray-500">
                      <Users className="w-12 h-12 mx-auto mb-2 opacity-40" />
                      <p>请从左侧选择角色</p>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

    </>
  );
}