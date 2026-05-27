import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Users, Clock, Search, Play, Upload, Sparkles, Trash2, X, ChevronLeft, Loader2 } from "lucide-react";
import FileUploader from "@/components/FileUploader";
import { analyzeModule } from "@/services/api";
import { showToast } from "@/components/Toast";
import {
  PRESET_MODULES,
  getCustomModules,
  saveCustomModule,
  deleteCustomModule,
  generateModuleId,
} from "@/data/modules";
import type { AnalyzedModule, CustomModule } from "@/data/modules";

const getDifficultyColor = (difficulty: string) => {
  switch (difficulty) {
    case "简单": return "text-green-400";
    case "中等": return "text-yellow-400";
    case "困难": return "text-orange-400";
    case "极难": return "text-red-400";
    default: return "text-gray-400";
  }
};

const getRuleColor = (rule: string) => {
  switch (rule) {
    case "COC 7th": return "bg-cyan-900/40 text-cyan-300";
    case "D&D 5e": return "bg-amber-900/40 text-amber-300";
    default: return "bg-gray-800/40 text-gray-300";
  }
};

type UploadStep = 1 | 2 | 3;

export default function WorkshopPage() {
  const navigate = useNavigate();
  const [searchKey, setSearchKey] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [customModules, setCustomModules] = useState<CustomModule[]>(getCustomModules);
  const [activeTab, setActiveTab] = useState<"preset" | "custom">("preset");

  // 上传模态框状态
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadStep, setUploadStep] = useState<UploadStep>(1);
  const [extractedText, setExtractedText] = useState("");
  const [extractedFileName, setExtractedFileName] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzedResult, setAnalyzedResult] = useState<AnalyzedModule | null>(null);
  const [analysisError, setAnalysisError] = useState("");

  // ==================== 数据筛选 ====================

  const allPresetModules = PRESET_MODULES.filter((mod) => {
    const matchSearch = !searchKey || mod.title.includes(searchKey) || mod.tags.some(t => t.includes(searchKey));
    const matchDifficulty = !difficultyFilter || mod.difficulty === difficultyFilter;
    return matchSearch && matchDifficulty;
  });

  const filteredCustomModules = customModules.filter((mod) => {
    const matchSearch = !searchKey || mod.title.includes(searchKey) || mod.tags.some(t => t.includes(searchKey));
    const matchDifficulty = !difficultyFilter || mod.difficulty === difficultyFilter;
    return matchSearch && matchDifficulty;
  });

  const displayedModules = activeTab === "preset" ? allPresetModules : filteredCustomModules;

  // ==================== 上传流程 ====================

  const handleTextExtracted = (text: string, fileName: string) => {
    setExtractedText(text);
    setExtractedFileName(fileName);
    setUploadStep(2);
  };

  const handleStartAnalysis = async () => {
    setIsAnalyzing(true);
    setAnalysisError("");
    try {
      const result = await analyzeModule(extractedText);
      setAnalyzedResult(result);
      setUploadStep(3);
    } catch (e) {
      setAnalysisError(e instanceof Error ? e.message : "AI 分析失败");
      showToast("AI 分析失败，请重试", "error");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveCustomModule = () => {
    if (!analyzedResult) return;
    const customModule: CustomModule = {
      id: generateModuleId(),
      title: analyzedResult.title || extractedFileName.replace(/\.[^.]+$/, ""),
      author: "自定义模组",
      ruleSystem: analyzedResult.ruleSystem || "COC 7th",
      players: analyzedResult.players || "2-4人",
      duration: analyzedResult.duration || "2-3小时",
      difficulty: analyzedResult.difficulty || "中等",
      tags: analyzedResult.tags || [],
      description: analyzedResult.description || "",
      coverColor: "#3a6e6e",
      jobs: analyzedResult.jobs.map(j => ({ name: j.name, avatarColor: undefined })),
      rawText: extractedText,
      analyzedData: analyzedResult,
      npcs: analyzedResult.npcs || [],
      locations: analyzedResult.locations || [],
      scenes: analyzedResult.scenes || [],
      specialRules: analyzedResult.specialRules || [],
      source: "custom",
      createdAt: new Date().toISOString(),
    };
    saveCustomModule(customModule);
    setCustomModules(getCustomModules());
    setActiveTab("custom");
    closeUploadModal();
    showToast("自定义模组已保存", "success");
  };

  const handleDeleteCustom = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("确定删除此自定义模组？")) return;
    deleteCustomModule(id);
    setCustomModules(getCustomModules());
    showToast("已删除", "info");
  };

  const closeUploadModal = () => {
    setShowUploadModal(false);
    setUploadStep(1);
    setExtractedText("");
    setExtractedFileName("");
    setAnalyzedResult(null);
    setAnalysisError("");
    setIsAnalyzing(false);
  };

  // ==================== 渲染辅助 ====================

  const editableAnalyzed = analyzedResult;

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="w-full max-w-6xl mx-auto py-8 px-4">
          {/* 标题 */}
          <div className="flex items-center justify-between mb-8">
            <h1 className="ark-title text-3xl flex items-center gap-2">
              <BookOpen className="w-7 h-7" /> 模组工坊
            </h1>
            <button
              className="ark-btn-primary text-sm flex items-center gap-2"
              onClick={() => setShowUploadModal(true)}
            >
              <Upload className="w-4 h-4" /> 上传自定义模组
            </button>
          </div>

          {/* Tab 切换 */}
          <div className="flex gap-2 mb-4">
            <button
              className={`text-sm px-4 py-1.5 rounded transition-colors ${
                activeTab === "preset"
                  ? "bg-[#3a9ea5] text-white"
                  : "bg-black/30 text-gray-400 hover:text-white"
              }`}
              onClick={() => setActiveTab("preset")}
            >
              预设模组 ({allPresetModules.length})
            </button>
            <button
              className={`text-sm px-4 py-1.5 rounded transition-colors ${
                activeTab === "custom"
                  ? "bg-[#3a9ea5] text-white"
                  : "bg-black/30 text-gray-400 hover:text-white"
              }`}
              onClick={() => setActiveTab("custom")}
            >
              自定义模组 ({filteredCustomModules.length})
            </button>
          </div>

          {/* 搜索和筛选 */}
          <div className="flex gap-3 mb-6">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                className="ark-input pl-10"
                placeholder="搜索模组名称、标签..."
                value={searchKey}
                onChange={(e) => setSearchKey(e.target.value)}
              />
            </div>
            <select
              className="ark-btn-outline flex items-center gap-1 text-sm px-3"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
            >
              <option value="">全部难度</option>
              <option value="简单">简单</option>
              <option value="中等">中等</option>
              <option value="困难">困难</option>
              <option value="极难">极难</option>
            </select>
          </div>

          {/* 模组卡片网格 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedModules.map((mod) => (
              <Card key={mod.id} className="ark-card flex flex-col hover:border-[#5bb8c0]/40 transition-all cursor-pointer group relative">
                {/* 封面占位 */}
                <div
                  className="h-32 rounded-t-md flex items-center justify-center relative"
                  style={{ background: `linear-gradient(135deg, ${mod.coverColor} 0%, ${mod.coverColor}88 100%)` }}
                >
                  <BookOpen className="w-10 h-10 text-white/40 group-hover:text-white/60 transition-colors" />
                  {activeTab === "custom" && (
                    <button
                      className="absolute top-2 right-2 p-1 bg-black/40 hover:bg-red-600/60 rounded text-gray-400 hover:text-white transition-colors"
                      onClick={(e) => handleDeleteCustom(mod.id, e)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <CardHeader className="pb-1">
                  <CardTitle className="ark-title text-base">{mod.title}</CardTitle>
                  <p className="text-xs text-gray-500">{mod.author}</p>
                </CardHeader>

                <CardContent className="flex-1 space-y-3">
                  <p className="text-xs text-gray-400 leading-relaxed line-clamp-2">
                    {mod.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${getRuleColor(mod.ruleSystem)}`}>
                      {mod.ruleSystem}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${getDifficultyColor(mod.difficulty)} bg-black/30`}>
                      {mod.difficulty}
                    </span>
                    {mod.tags.slice(0, 2).map(tag => (
                      <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-gray-400">
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 text-[11px] text-gray-500">
                    <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {mod.players}</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {mod.duration}</span>
                  </div>

                  <button
                    className="w-full ark-btn-primary text-xs py-1.5 mt-1 flex items-center justify-center gap-1"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/room?moduleId=${mod.id}`);
                    }}
                  >
                    <Play className="w-3 h-3" /> 使用此模组创建房间
                  </button>
                </CardContent>
              </Card>
            ))}
          </div>

          {displayedModules.length === 0 && (
            <div className="text-center text-gray-500 py-16">
              <BookOpen className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>{activeTab === "custom" ? "暂无自定义模组" : "没有匹配的模组"}</p>
            </div>
          )}
        </div>
      </div>

      {/* ==================== 上传模组模态框 ==================== */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-start justify-center pt-16 overflow-y-auto">
          <div className="ark-card w-full max-w-2xl m-4 p-0">
            {/* 模态框头部 */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
              <h2 className="ark-title text-lg flex items-center gap-2">
                {uploadStep === 1 && <Upload className="w-5 h-5" />}
                {uploadStep === 2 && <BookOpen className="w-5 h-5" />}
                {uploadStep === 3 && <Sparkles className="w-5 h-5" />}
                {uploadStep === 1 ? "上传模组文件" : uploadStep === 2 ? "预览提取文本" : "AI 分析结果"}
              </h2>
              <button onClick={closeUploadModal} className="text-gray-500 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6">
              {/* ===== Step 1: 文件上传 ===== */}
              {uploadStep === 1 && (
                <FileUploader
                  onTextExtracted={handleTextExtracted}
                  onError={(err) => showToast(err, "error")}
                />
              )}

              {/* ===== Step 2: 预览文本 ===== */}
              {uploadStep === 2 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <BookOpen className="w-4 h-4" />
                    <span>{extractedFileName}</span>
                    <span className="text-gray-600">({extractedText.length} 字符)</span>
                  </div>
                  <div className="ark-card bg-black/20 p-4 max-h-64 overflow-y-auto">
                    <pre className="text-sm text-gray-300 whitespace-pre-wrap font-sans">
                      {extractedText.slice(0, 3000)}
                      {extractedText.length > 3000 && (
                        <span className="text-gray-500">\n\n... 文本过长，已截断显示。完整文本（{extractedText.length}字符）将在分析时使用。</span>
                      )}
                    </pre>
                  </div>
                  <div className="flex gap-3 justify-end">
                    <button
                      className="ark-btn-outline text-sm"
                      onClick={() => setUploadStep(1)}
                    >
                      <ChevronLeft className="w-4 h-4" /> 返回
                    </button>
                    <button
                      className="ark-btn-primary text-sm flex items-center gap-2"
                      onClick={handleStartAnalysis}
                      disabled={isAnalyzing}
                    >
                      {isAnalyzing ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> 分析中...</>
                      ) : (
                        <><Sparkles className="w-4 h-4" /> AI 分析模组</>
                      )}
                    </button>
                  </div>
                  {analysisError && (
                    <p className="text-red-400 text-sm">{analysisError}</p>
                  )}
                </div>
              )}

              {/* ===== Step 3: AI 分析结果审核 ===== */}
              {uploadStep === 3 && editableAnalyzed && (
                <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                  {/* 基本信息 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">基本信息</h3>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-gray-500">标题</label>
                        <input
                          className="ark-input text-sm"
                          value={editableAnalyzed.title}
                          onChange={(e) => setAnalyzedResult({ ...editableAnalyzed, title: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-500">规则系统</label>
                        <select
                          className="ark-input text-sm"
                          value={editableAnalyzed.ruleSystem}
                          onChange={(e) => setAnalyzedResult({ ...editableAnalyzed, ruleSystem: e.target.value as AnalyzedModule["ruleSystem"] })}
                        >
                          <option value="COC 7th">COC 7th</option>
                          <option value="D&D 5e">D&D 5e</option>
                          <option value="通用">通用</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-500">难度</label>
                        <select
                          className="ark-input text-sm"
                          value={editableAnalyzed.difficulty}
                          onChange={(e) => setAnalyzedResult({ ...editableAnalyzed, difficulty: e.target.value })}
                        >
                          <option value="简单">简单</option>
                          <option value="中等">中等</option>
                          <option value="困难">困难</option>
                          <option value="极难">极难</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-500">人数</label>
                        <input
                          className="ark-input text-sm"
                          value={editableAnalyzed.players}
                          onChange={(e) => setAnalyzedResult({ ...editableAnalyzed, players: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-500">时长</label>
                        <input
                          className="ark-input text-sm"
                          value={editableAnalyzed.duration}
                          onChange={(e) => setAnalyzedResult({ ...editableAnalyzed, duration: e.target.value })}
                        />
                      </div>
                    </div>
                  </section>

                  {/* 描述 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">描述</h3>
                    <textarea
                      className="ark-input text-sm w-full resize-none"
                      rows={2}
                      value={editableAnalyzed.description}
                      onChange={(e) => setAnalyzedResult({ ...editableAnalyzed, description: e.target.value })}
                    />
                  </section>

                  {/* 标签 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">标签</h3>
                    <input
                      className="ark-input text-sm w-full"
                      placeholder="逗号分隔"
                      value={editableAnalyzed.tags.join(", ")}
                      onChange={(e) => setAnalyzedResult({
                        ...editableAnalyzed,
                        tags: e.target.value.split(/[,，]/).map(s => s.trim()).filter(Boolean),
                      })}
                    />
                  </section>

                  {/* 职业 & 技能加成 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">
                      职业与技能加成 ({editableAnalyzed.jobs.length})
                    </h3>
                    <div className="space-y-2">
                      {editableAnalyzed.jobs.map((job, idx) => (
                        <div key={idx} className="ark-card bg-black/20 p-3">
                          <div className="flex items-center gap-2 mb-1">
                            <input
                              className="ark-input text-sm flex-1"
                              placeholder="职业名"
                              value={job.name}
                              onChange={(e) => {
                                const newJobs = [...editableAnalyzed.jobs];
                                newJobs[idx] = { ...newJobs[idx], name: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, jobs: newJobs });
                              }}
                            />
                            <button
                              className="text-gray-500 hover:text-red-400"
                              onClick={() => {
                                const newJobs = editableAnalyzed.jobs.filter((_, i) => i !== idx);
                                setAnalyzedResult({ ...editableAnalyzed, jobs: newJobs });
                              }}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(job.bonus).map(([skill, bonus]) => (
                              <span key={skill} className="text-[10px] px-1.5 py-0.5 bg-[#3a9ea5]/20 text-[#5bb8c0] rounded flex items-center gap-1">
                                {skill} +{bonus}
                                <button
                                  className="hover:text-red-400"
                                  onClick={() => {
                                    const newJobs = [...editableAnalyzed.jobs];
                                    const newBonus = { ...newJobs[idx].bonus };
                                    delete newBonus[skill];
                                    newJobs[idx] = { ...newJobs[idx], bonus: newBonus };
                                    setAnalyzedResult({ ...editableAnalyzed, jobs: newJobs });
                                  }}
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </span>
                            ))}
                            <button
                              className="text-[10px] px-1.5 py-0.5 bg-black/30 text-gray-400 hover:text-white rounded"
                              onClick={() => {
                                const skillName = prompt("输入技能名（如：侦查、话术）：");
                                if (!skillName) return;
                                const bonusVal = parseInt(prompt("输入加成值（如 20）：") || "0");
                                if (!bonusVal) return;
                                const newJobs = [...editableAnalyzed.jobs];
                                const newBonus = { ...newJobs[idx].bonus, [skillName]: bonusVal };
                                newJobs[idx] = { ...newJobs[idx], bonus: newBonus };
                                setAnalyzedResult({ ...editableAnalyzed, jobs: newJobs });
                              }}
                            >
                              + 技能
                            </button>
                          </div>
                        </div>
                      ))}
                      <button
                        className="text-xs text-gray-400 hover:text-white ark-btn-outline py-1 px-3"
                        onClick={() => {
                          const name = prompt("输入职业名：");
                          if (!name) return;
                          setAnalyzedResult({
                            ...editableAnalyzed,
                            jobs: [...editableAnalyzed.jobs, { name, bonus: {} }],
                          });
                        }}
                      >
                        + 添加职业
                      </button>
                    </div>
                  </section>

                  {/* NPCs */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">
                      NPC ({editableAnalyzed.npcs.length})
                    </h3>
                    <div className="space-y-2">
                      {editableAnalyzed.npcs.map((npc, idx) => (
                        <div key={idx} className="flex gap-2 items-start ark-card bg-black/20 p-2">
                          <div className="flex-1 space-y-1">
                            <input className="ark-input text-sm w-full" placeholder="名字" value={npc.name}
                              onChange={(e) => {
                                const arr = [...editableAnalyzed.npcs];
                                arr[idx] = { ...arr[idx], name: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, npcs: arr });
                              }} />
                            <input className="ark-input text-sm w-full" placeholder="角色" value={npc.role}
                              onChange={(e) => {
                                const arr = [...editableAnalyzed.npcs];
                                arr[idx] = { ...arr[idx], role: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, npcs: arr });
                              }} />
                            <input className="ark-input text-sm w-full" placeholder="描述" value={npc.description}
                              onChange={(e) => {
                                const arr = [...editableAnalyzed.npcs];
                                arr[idx] = { ...arr[idx], description: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, npcs: arr });
                              }} />
                          </div>
                          <button className="text-gray-500 hover:text-red-400 mt-1" onClick={() => {
                            const arr = editableAnalyzed.npcs.filter((_, i) => i !== idx);
                            setAnalyzedResult({ ...editableAnalyzed, npcs: arr });
                          }}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button className="text-xs text-gray-400 hover:text-white ark-btn-outline py-1 px-3"
                        onClick={() => setAnalyzedResult({
                          ...editableAnalyzed,
                          npcs: [...editableAnalyzed.npcs, { name: "", role: "", description: "" }],
                        })}>
                        + 添加 NPC
                      </button>
                    </div>
                  </section>

                  {/* 地点 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">
                      地点 ({editableAnalyzed.locations.length})
                    </h3>
                    <div className="space-y-2">
                      {editableAnalyzed.locations.map((loc, idx) => (
                        <div key={idx} className="flex gap-2 items-start ark-card bg-black/20 p-2">
                          <div className="flex-1 space-y-1">
                            <input className="ark-input text-sm w-full" placeholder="名称" value={loc.name}
                              onChange={(e) => {
                                const arr = [...editableAnalyzed.locations];
                                arr[idx] = { ...arr[idx], name: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, locations: arr });
                              }} />
                            <input className="ark-input text-sm w-full" placeholder="描述" value={loc.description}
                              onChange={(e) => {
                                const arr = [...editableAnalyzed.locations];
                                arr[idx] = { ...arr[idx], description: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, locations: arr });
                              }} />
                          </div>
                          <button className="text-gray-500 hover:text-red-400 mt-1" onClick={() => {
                            const arr = editableAnalyzed.locations.filter((_, i) => i !== idx);
                            setAnalyzedResult({ ...editableAnalyzed, locations: arr });
                          }}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button className="text-xs text-gray-400 hover:text-white ark-btn-outline py-1 px-3"
                        onClick={() => setAnalyzedResult({
                          ...editableAnalyzed,
                          locations: [...editableAnalyzed.locations, { name: "", description: "" }],
                        })}>
                        + 添加地点
                      </button>
                    </div>
                  </section>

                  {/* 场景 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">
                      场景 ({editableAnalyzed.scenes.length})
                    </h3>
                    <div className="space-y-2">
                      {editableAnalyzed.scenes.map((scene, idx) => (
                        <div key={idx} className="flex gap-2 items-start ark-card bg-black/20 p-2">
                          <div className="flex-1 space-y-1">
                            <div className="flex gap-2">
                              <input className="ark-input text-sm flex-1" placeholder="名称" value={scene.name}
                                onChange={(e) => {
                                  const arr = [...editableAnalyzed.scenes];
                                  arr[idx] = { ...arr[idx], name: e.target.value };
                                  setAnalyzedResult({ ...editableAnalyzed, scenes: arr });
                                }} />
                              <input className="ark-input text-sm w-16" type="number" placeholder="顺序" value={scene.order}
                                onChange={(e) => {
                                  const arr = [...editableAnalyzed.scenes];
                                  arr[idx] = { ...arr[idx], order: parseInt(e.target.value) || 0 };
                                  setAnalyzedResult({ ...editableAnalyzed, scenes: arr });
                                }} />
                            </div>
                            <input className="ark-input text-sm w-full" placeholder="描述" value={scene.description}
                              onChange={(e) => {
                                const arr = [...editableAnalyzed.scenes];
                                arr[idx] = { ...arr[idx], description: e.target.value };
                                setAnalyzedResult({ ...editableAnalyzed, scenes: arr });
                              }} />
                          </div>
                          <button className="text-gray-500 hover:text-red-400 mt-1" onClick={() => {
                            const arr = editableAnalyzed.scenes.filter((_, i) => i !== idx);
                            setAnalyzedResult({ ...editableAnalyzed, scenes: arr });
                          }}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button className="text-xs text-gray-400 hover:text-white ark-btn-outline py-1 px-3"
                        onClick={() => setAnalyzedResult({
                          ...editableAnalyzed,
                          scenes: [...editableAnalyzed.scenes, { name: "", description: "", order: editableAnalyzed.scenes.length + 1 }],
                        })}>
                        + 添加场景
                      </button>
                    </div>
                  </section>

                  {/* 特殊规则 */}
                  <section>
                    <h3 className="text-sm font-semibold text-[#5bb8c0] mb-2">
                      特殊规则 ({editableAnalyzed.specialRules.length})
                    </h3>
                    <div className="space-y-2">
                      {editableAnalyzed.specialRules.map((rule, idx) => (
                        <div key={idx} className="flex gap-2 items-center ark-card bg-black/20 p-2">
                          <input className="ark-input text-sm flex-1" value={rule}
                            onChange={(e) => {
                              const arr = [...editableAnalyzed.specialRules];
                              arr[idx] = e.target.value;
                              setAnalyzedResult({ ...editableAnalyzed, specialRules: arr });
                            }} />
                          <button className="text-gray-500 hover:text-red-400" onClick={() => {
                            const arr = editableAnalyzed.specialRules.filter((_, i) => i !== idx);
                            setAnalyzedResult({ ...editableAnalyzed, specialRules: arr });
                          }}>
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button className="text-xs text-gray-400 hover:text-white ark-btn-outline py-1 px-3"
                        onClick={() => setAnalyzedResult({
                          ...editableAnalyzed,
                          specialRules: [...editableAnalyzed.specialRules, ""],
                        })}>
                        + 添加规则
                      </button>
                    </div>
                  </section>

                  {/* 底部按钮 */}
                  <div className="flex gap-3 justify-end pt-4 border-t border-gray-700 sticky bottom-0 bg-[#1a1a2e] py-4 -mx-6 px-6 -mb-6">
                    <button className="ark-btn-outline text-sm flex items-center gap-2"
                      onClick={() => { handleStartAnalysis(); }}>
                      <Sparkles className="w-4 h-4" /> 重新分析
                    </button>
                    <button className="ark-btn-outline text-sm"
                      onClick={() => setUploadStep(2)}>
                      <ChevronLeft className="w-4 h-4" /> 返回
                    </button>
                    <button className="ark-btn-primary text-sm flex items-center gap-2"
                      onClick={handleSaveCustomModule}>
                      确认保存
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
