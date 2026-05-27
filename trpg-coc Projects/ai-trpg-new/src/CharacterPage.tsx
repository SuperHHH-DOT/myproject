import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { saveCharacterCard, exportCharacterCardAsJson } from "./characterUtils";
import { showToast } from "@/components/Toast";
import EquipmentBonusesBadge from "@/components/EquipmentBonusesBadge";
import type { CharacterCard } from "./characterUtils";
import { 
  User, Calendar, VenusAndMars, Briefcase, PenLine, Check, RefreshCw, 
  Dice6, Heart, Brain, Shield, Sparkles, Plus, Trash2, Info, 
  BookOpen, Target, Award, Settings, Save, LogOut, Star, HelpCircle, Download,
  Clock, Activity, TrendingUp, Minus, X, Edit2, ChevronLeft, ChevronRight
} from 'lucide-react';
// 引入共享模组数据
import { getModuleJobs } from "@/data/modules";

// ========== 类型定义（扩展 Job）==========
type Skill = { 
  id: number; 
  name: string; 
  initial: number;
  jobAllocated: number;
  hobbyAllocated: number;
  isCustom: boolean;
};
export type Equipment = { 
  id: number; 
  name: string; 
  count: number; 
  desc: string;
  hpBonus: number;      // HP加成
  armor: number;        // 护甲（减免伤害）
  damageDice: string;   // 伤害骰子（如 "1d6"）
  strBonus: number;     // 力量加成
  dexBonus: number;     // 敏捷加成
};
type Job = { 
  name: string; 
  bonus: Record<string, number>;
  avatarColor?: string; // 新增
};
type AgeAdjustment = {
  eduChecks: number;
  physicalDeduction: number;
  chaDeduction: number;
  strSizDeduction: number;
  eduDeduction: number;
  luckReroll: boolean;
  movAdjustment: number;
};

// ========== 常量配置 ==========
// 默认全职业列表（当无模组时使用）
const DEFAULT_JOBS: Job[] = [
  { name: "无职业", bonus: {}, avatarColor: "#4a4a4a" },
  { name: "侦探", bonus: {}, avatarColor: "#2c5f2d" },
  { name: "医生", bonus: {}, avatarColor: "#ffffff" },
  { name: "警察", bonus: {}, avatarColor: "#1a3a5c" },
  { name: "记者", bonus: {}, avatarColor: "#5a4a3a" },
  { name: "学者", bonus: {}, avatarColor: "#3a3a6e" },
  { name: "司机", bonus: {}, avatarColor: "#4a3a2a" },
  { name: "考古学家", bonus: {}, avatarColor: "#8b6914" },
  { name: "自定义职业", bonus: {}, avatarColor: "#3a6e6e" },
];

const BASE_SKILLS_INITIAL: Skill[] = [
  { id: 1, name: "格斗", initial: 50, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 2, name: "射击", initial: 40, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 3, name: "侦查", initial: 60, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 4, name: "聆听", initial: 50, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 5, name: "话术", initial: 40, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 6, name: "图书馆使用", initial: 50, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 7, name: "潜行", initial: 30, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 8, name: "驾驶", initial: 30, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 9, name: "医疗", initial: 20, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 10, name: "神秘学", initial: 10, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 11, name: "历史", initial: 10, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
  { id: 12, name: "药学", initial: 5, jobAllocated: 0, hobbyAllocated: 0, isCustom: false },
];

const TOTAL_MAX_POINT = 460;
const SINGLE_ATTR_MAX = 99;
const SKILL_MAX = 99;
const NORMAL_ATTR_MIN = 15;
const SPECIAL_ATTR_MIN = 40;
const DICE_ROLL_MAX_COUNT = 5;
const AGE_MIN = 15;
const AGE_MAX = 90;

const AGE_RULES: Record<string, AgeAdjustment> = {
  "15-19": { eduChecks: 0, physicalDeduction: 0, chaDeduction: 0, strSizDeduction: 5, eduDeduction: 5, luckReroll: true, movAdjustment: 0 },
  "20-39": { eduChecks: 1, physicalDeduction: 0, chaDeduction: 0, strSizDeduction: 0, eduDeduction: 0, luckReroll: false, movAdjustment: 0 },
  "40-49": { eduChecks: 2, physicalDeduction: 10, chaDeduction: 5, strSizDeduction: 0, eduDeduction: 0, luckReroll: false, movAdjustment: -1 },
  "50-59": { eduChecks: 3, physicalDeduction: 10, chaDeduction: 10, strSizDeduction: 0, eduDeduction: 0, luckReroll: false, movAdjustment: -1 },
  "60-69": { eduChecks: 4, physicalDeduction: 20, chaDeduction: 15, strSizDeduction: 0, eduDeduction: 0, luckReroll: false, movAdjustment: -2 },
  "70-79": { eduChecks: 4, physicalDeduction: 40, chaDeduction: 20, strSizDeduction: 0, eduDeduction: 0, luckReroll: false, movAdjustment: -3 },
  "80-90": { eduChecks: 4, physicalDeduction: 80, chaDeduction: 25, strSizDeduction: 0, eduDeduction: 0, luckReroll: false, movAdjustment: -4 },
};

const DEFAULT_DATA = {
  id: "",
  name: "",
  age: 20,
  gender: "",
  selectedJob: DEFAULT_JOBS[0],
  story: "",
  customJobInput: "",
  confirmedCustomJobName: "",
  str: 50,
  con: 50,
  dex: 50,
  int: 50,
  pow: 50,
  cha: 50,
  siz: 50,
  edu: 50,
  luck: null as number | null,
  attributeMode: 'manual' as 'manual' | 'dice',
  diceRollCount: 0,
  baseSkills: BASE_SKILLS_INITIAL,
  customSkillName: "",
  customSkills: [] as Skill[],
  equipName: "",
  equipCount: 1,
  equipDesc: "",
  equipmentList: [] as Equipment[],
  ageAdjustment: AGE_RULES["20-39"],
  eduCheckResults: [] as number[],
  physicalDeduction: { str: 0, con: 0, dex: 0 },
  ageRuleApplied: false,
  luckRolls: [] as number[],
};

// ========== 工具函数 ==========
const loadSavedData = () => {
  const saved = localStorage.getItem("character_draft");
  if (!saved) return DEFAULT_DATA;
  try {
    const parsed = JSON.parse(saved);
    const job = DEFAULT_JOBS.find(j => j.name === parsed.selectedJob?.name) || DEFAULT_JOBS[0];
    const age = parsed.age || 20;
    const ageGroup = getAgeGroup(age);
    return { 
      ...DEFAULT_DATA, 
      ...parsed, 
      selectedJob: job,
      ageAdjustment: AGE_RULES[ageGroup],
    };
  } catch (e) {
    return DEFAULT_DATA;
  }
};

const getAgeGroup = (age: number): string => {
  if (age < 20) return "15-19";
  if (age < 40) return "20-39";
  if (age < 50) return "40-49";
  if (age < 60) return "50-59";
  if (age < 70) return "60-69";
  if (age < 80) return "70-79";
  return "80-90";
};

const calculateAgeAdjustments = (
  _age: number, 
  str: number, 
  con: number, 
  dex: number, 
  cha: number, 
  edu: number, 
  siz: number, 
  physicalDeduction: { str: number; con: number; dex: number }, 
  eduCheckResults: number[], 
  ageAdjustment: AgeAdjustment
) => {
  let adjustedStr = str;
  let adjustedCon = con;
  let adjustedDex = dex;
  let adjustedCha = cha;
  let adjustedEdu = edu;
  let adjustedSiz = siz;
  let totalPhysicalDeduction = 0;
  
  if (ageAdjustment.strSizDeduction > 0) {
    adjustedStr = Math.max(NORMAL_ATTR_MIN, str - ageAdjustment.strSizDeduction);
    adjustedSiz = Math.max(SPECIAL_ATTR_MIN, siz);
    adjustedEdu = Math.max(SPECIAL_ATTR_MIN, edu - ageAdjustment.eduDeduction);
  }
  
  if (ageAdjustment.physicalDeduction > 0) {
    adjustedStr = Math.max(NORMAL_ATTR_MIN, str - physicalDeduction.str);
    adjustedCon = Math.max(NORMAL_ATTR_MIN, con - physicalDeduction.con);
    adjustedDex = Math.max(NORMAL_ATTR_MIN, dex - physicalDeduction.dex);
    totalPhysicalDeduction = physicalDeduction.str + physicalDeduction.con + physicalDeduction.dex;
  }
  
  if (ageAdjustment.chaDeduction > 0) {
    adjustedCha = Math.max(NORMAL_ATTR_MIN, cha - ageAdjustment.chaDeduction);
  }
  
  eduCheckResults.forEach(result => {
    adjustedEdu = Math.min(SINGLE_ATTR_MAX, adjustedEdu + result);
  });
  
  return { 
    adjustedStr, adjustedCon, adjustedDex, adjustedCha, adjustedEdu, adjustedSiz,
    totalPhysicalDeduction,
    totalEduBonus: eduCheckResults.reduce((sum, val) => sum + val, 0)
  };
};

// ========== 主组件 ==========
export default function CharacterPage() {
  const navigate = useNavigate();
  const initData = loadSavedData();

  // 从 URL 获取模组 ID 并确定职业列表
  const searchParams = new URLSearchParams(window.location.search);
  const moduleId = searchParams.get('moduleId');

  const moduleJobs = getModuleJobs(moduleId);

  // 步骤状态（0-4）
  const [currentStep, setCurrentStep] = useState(0);

  const [selectedSkillType, setSelectedSkillType] = useState<'job' | 'hobby'>('job');

  // 所有原始状态
  const [cardId, setCardId] = useState(initData.id);
  const [name, setName] = useState(initData.name);
  const [age, setAge] = useState(initData.age);
  const [gender, setGender] = useState(initData.gender);
  const [selectedJob, setSelectedJob] = useState<Job>(
    moduleJobs.length > 0 ? moduleJobs[0] : initData.selectedJob
  );
  const [story, setStory] = useState(initData.story);
  const [customJobInput, setCustomJobInput] = useState(initData.customJobInput);
  const [confirmedCustomJobName, setConfirmedCustomJobName] = useState(initData.confirmedCustomJobName);
  
  const [str, setStr] = useState(initData.str);
  const [con, setCon] = useState(initData.con);
  const [dex, setDex] = useState(initData.dex);
  const [int, setInt] = useState(initData.int);
  const [pow, setPow] = useState(initData.pow);
  const [cha, setCha] = useState(initData.cha);
  const [siz, setSiz] = useState(initData.siz);
  const [edu, setEdu] = useState(initData.edu);
  
  const [attributeMode, setAttributeMode] = useState<'manual' | 'dice'>(initData.attributeMode);
  const [diceRollCount, setDiceRollCount] = useState(initData.diceRollCount);
  
  const [luck, setLuck] = useState<number | null>(initData.luck);
  const [luckRolled, setLuckRolled] = useState(initData.luck !== null);
  const [luckResult, setLuckResult] = useState<string | null>(null);
  const [luckRolls, setLuckRolls] = useState<number[]>(initData.luckRolls);

  const [baseSkills, setBaseSkills] = useState<Skill[]>(initData.baseSkills);
  const [customSkillName, setCustomSkillName] = useState(initData.customSkillName);
  const [customSkills, setCustomSkills] = useState<Skill[]>(initData.customSkills);
  const [jobSkillPointsRemaining, setJobSkillPointsRemaining] = useState(0);
  const [hobbySkillPointsRemaining, setHobbySkillPointsRemaining] = useState(0);

  const [equipName, setEquipName] = useState(initData.equipName);
  const [equipCount, setEquipCount] = useState(initData.equipCount);
  const [equipDesc, setEquipDesc] = useState(initData.equipDesc);
  const [equipHpBonus, setEquipHpBonus] = useState(0);
const [equipArmor, setEquipArmor] = useState(0);
const [equipDamageDice, setEquipDamageDice] = useState("");
const [equipStrBonus, setEquipStrBonus] = useState(0);
const [equipDexBonus, setEquipDexBonus] = useState(0);
  const [equipmentList, setEquipmentList] = useState<Equipment[]>(initData.equipmentList);

  const [ageAdjustment, setAgeAdjustment] = useState<AgeAdjustment>(initData.ageAdjustment);
  const [eduCheckResults, setEduCheckResults] = useState<number[]>(initData.eduCheckResults);
  const [physicalDeduction, setPhysicalDeduction] = useState(initData.physicalDeduction);
  const [ageRuleApplied, setAgeRuleApplied] = useState(initData.ageRuleApplied);

  const totalAttributes = str + con + dex + int + pow + cha + siz + edu;
  const canAddMorePoint = totalAttributes < TOTAL_MAX_POINT;
  const remainRollCount = DICE_ROLL_MAX_COUNT - diceRollCount;
  
  const { adjustedStr, adjustedCon, adjustedDex, adjustedCha, adjustedEdu, adjustedSiz, totalPhysicalDeduction, totalEduBonus } = 
    calculateAgeAdjustments(age, str, con, dex, cha, edu, siz, physicalDeduction, eduCheckResults, ageAdjustment);
  
  const isPhysicalDeductionComplete = totalPhysicalDeduction === ageAdjustment.physicalDeduction;
  const isEduCheckComplete = eduCheckResults.length === ageAdjustment.eduChecks;

  // 所有 useEffect
  useEffect(() => {
    if (ageRuleApplied) {
      const totalJob = adjustedEdu * 2;
      const totalHobby = int * 2;
      setJobSkillPointsRemaining(totalJob);
      setHobbySkillPointsRemaining(totalHobby);
      setBaseSkills(BASE_SKILLS_INITIAL);
      setCustomSkills([]);
    }
  }, [adjustedEdu, int, ageRuleApplied]);

  useEffect(() => {
    const user = localStorage.getItem("currentUser");
    if (!user && window.location.pathname !== "/login") {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    const group = getAgeGroup(age);
    setAgeAdjustment(AGE_RULES[group]);
    setEduCheckResults([]);
    setPhysicalDeduction({ str: 0, con: 0, dex: 0 });
    setAgeRuleApplied(false);
  }, [age]);

  useEffect(() => {
    const data = {
      id: cardId,
      name, age, gender, selectedJob, story, customJobInput, confirmedCustomJobName,
      str, con, dex, int, pow, cha, siz, edu, luck, attributeMode, diceRollCount, 
      baseSkills, customSkillName, customSkills, equipName, equipCount, equipDesc, equipmentList, 
      ageAdjustment, eduCheckResults, physicalDeduction, ageRuleApplied, luckRolls 
    };
    localStorage.setItem("character_draft", JSON.stringify(data));
  }, [name, age, gender, str, con, dex, int, pow, cha, siz, edu, luck, equipmentList, baseSkills, customSkills]);

  // 所有功能函数（保持不变）
  const confirmCustomJob = () => {
    if (customJobInput.trim()) {
      setConfirmedCustomJobName(customJobInput.trim());
    }
  };

  const rollLuckValue = () => {
    if (luckRolled && !ageAdjustment.luckReroll) {
      showToast("幸运值已投掷，无法再次修改！", "error")
      return;
    }
    if (luckRolls.length >= 2 && ageAdjustment.luckReroll) {
      showToast("15-19岁仅可投掷2次幸运值并选择较好的一次！", "error")
      return;
    }
    
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const val = (d1 + d2) * 5;
    const newRolls = [...luckRolls, val];
    setLuckRolls(newRolls);

    if (ageAdjustment.luckReroll && newRolls.length === 2) {
      const best = Math.max(...newRolls);
      setLuck(best);
      setLuckResult(`幸运值投掷结果：${newRolls[0]} 和 ${newRolls[1]} → 选择较高值 ${best}`);
    } else {
      setLuck(val);
      setLuckResult(`幸运值投掷成功：${d1} + ${d2} = ${d1 + d2} → ×5 = ${val}`);
    }
    setLuckRolled(true);
  };

  const performEduCheck = () => {
    if (eduCheckResults.length >= ageAdjustment.eduChecks) {
      showToast(`已完成${ageAdjustment.eduChecks}次教育增强检定，无需再进行！`, "error");
      return;
    }
    const d100 = Math.floor(Math.random() * 100) + 1;
    const bonus = d100 <= edu ? 5 : d100 > 95 ? -5 : 0;
    setEduCheckResults([...eduCheckResults, bonus]);
    showToast(`教育增强检定结果：${d100} → ${bonus > 0 ? "成功+5 EDU" : bonus < 0 ? "大失败-5 EDU" : "失败无变化"}`, "info");
  };

  const adjustPhysicalDeduction = (attr: 'str' | 'con' | 'dex', num: number) => {
    if (!ageAdjustment.physicalDeduction) return;
    const curr = physicalDeduction[attr];
    const val = Math.max(0, Math.min(curr + num, ageAdjustment.physicalDeduction));
    const newVal = { ...physicalDeduction, [attr]: val };
    if (newVal.str + newVal.con + newVal.dex > ageAdjustment.physicalDeduction) {
      return;
    }
    setPhysicalDeduction(newVal);
  };

  const applyAgeRules = () => {
    if (ageAdjustment.physicalDeduction > 0 && !isPhysicalDeductionComplete) {
      showToast(`请先分配完${ageAdjustment.physicalDeduction}点物理属性减值！`, "error");
      return;
    }
    if (ageAdjustment.eduChecks > 0 && !isEduCheckComplete) {
      showToast(`请先完成${ageAdjustment.eduChecks}次教育增强检定！`, "error");
      return;
    }
    setAgeRuleApplied(true);
    showToast("年龄规则已成功应用！", "success");
};

  const resetAgeRules = () => {
    setEduCheckResults([]);
    setPhysicalDeduction({ str: 0, con: 0, dex: 0 });
    setAgeRuleApplied(false);
    setLuck(null);
    setLuckRolled(false);
    setLuckResult(null);
    setJobSkillPointsRemaining(0);
    setHobbySkillPointsRemaining(0);
    setBaseSkills(BASE_SKILLS_INITIAL);
    setCustomSkills([]);
    showToast("年龄规则已重置！", "success");
  };

  const validateAndFixAttribute = (raw: number, min: number, setter: (v: number) => void) => {
    if (attributeMode === 'dice') return;
    if (isNaN(raw)) {
      setter(min);
      return;
    }
    const fixed = Math.round(raw / 5) * 5;
    const final = Math.max(min, Math.min(SINGLE_ATTR_MAX, fixed));
    if (final !== raw) {
      setter(final);
    }
  };

  const rollAllAttributes = () => {
    if (diceRollCount >= DICE_ROLL_MAX_COUNT) return;
    setStr((Math.floor(Math.random() * 18) + 1) * 5);
    setCon((Math.floor(Math.random() * 18) + 1) * 5);
    setDex((Math.floor(Math.random() * 18) + 1) * 5);
    setInt((Math.floor(Math.random() * 18) + 1) * 5);
    setPow((Math.floor(Math.random() * 18) + 1) * 5);
    setCha((Math.floor(Math.random() * 18) + 1) * 5);
    setSiz((Math.floor(Math.random() * 18) + 4) * 5);
    setEdu((Math.floor(Math.random() * 18) + 6) * 5);
    setDiceRollCount((prev: number) => prev + 1);
  };

  const updateSkillPoints = (
    skillId: number, 
    type: 'job' | 'hobby', 
    change: number, 
    isCustomSkill: boolean
  ) => {
    if (!ageRuleApplied) {
      showToast("请先应用年龄规则，才能分配技能点！", "error");
      return;
    }

    if (type === 'job' && isCustomSkill) {
      showToast("职业技能点只能分配给基础技能！", "error");
      return;
    }

    const targetSkills = isCustomSkill ? customSkills : baseSkills;
    const skill = targetSkills.find(s => s.id === skillId);
    if (!skill) return;

    const currentAllocated = type === 'job' ? skill.jobAllocated : skill.hobbyAllocated;
    const newAllocated = currentAllocated + change;
    const totalSkillValue = skill.initial + skill.jobAllocated + skill.hobbyAllocated + change;

    if (totalSkillValue < skill.initial) {
      showToast(`技能不能低于初始值 ${skill.initial}`, "error");
      return;
    }

    if (totalSkillValue > SKILL_MAX) {
      showToast(`技能上限为 ${SKILL_MAX}`, "error");
      return;
    }

    if (change > 0) {
      if (type === 'job' && jobSkillPointsRemaining < change) {
        showToast("职业技能点不足！", "error");
        return;
      }
      if (type === 'hobby' && hobbySkillPointsRemaining < change) {
        showToast("兴趣技能点不足！", "error");
        return;
      }
    }

    if (isCustomSkill) {
      setCustomSkills(prev => prev.map(s => {
        if (s.id === skillId) {
          return {
            ...s,
            jobAllocated: type === 'job' ? newAllocated : s.jobAllocated,
            hobbyAllocated: type === 'hobby' ? newAllocated : s.hobbyAllocated,
          };
        }
        return s;
      }));
    } else {
      setBaseSkills(prev => prev.map(s => {
        if (s.id === skillId) {
          return {
            ...s,
            jobAllocated: type === 'job' ? newAllocated : s.jobAllocated,
            hobbyAllocated: type === 'hobby' ? newAllocated : s.hobbyAllocated,
          };
        }
        return s;
      }));
    }

    if (type === 'job') {
      setJobSkillPointsRemaining(prev => prev - change);
    } else {
      setHobbySkillPointsRemaining(prev => prev - change);
    }
  };

  const addCustomSkill = () => {
    if (!ageRuleApplied) {
      showToast("请先应用年龄规则！", "error");
      return;
    }
    if (customSkillName.trim()) {
      const newSkill: Skill = {
        id: Date.now(),
        name: customSkillName.trim(),
        initial: 0,
        jobAllocated: 0,
        hobbyAllocated: 0,
        isCustom: true,
      };
      setCustomSkills(prev => [...prev, newSkill]);
      setCustomSkillName("");
    }
  };

  const deleteCustomSkill = (id: number) => {
    const skill = customSkills.find(s => s.id === id);
    if (skill) {
      setJobSkillPointsRemaining(prev => prev + skill.jobAllocated);
      setHobbySkillPointsRemaining(prev => prev + skill.hobbyAllocated);
    }
    setCustomSkills(prev => prev.filter(s => s.id !== id));
  };

  const addEquipment = () => {
  if (equipName.trim()) {
    setEquipmentList((prev: Equipment[]) => [...prev, { 
      id: Date.now(), 
      name: equipName, 
      count: equipCount, 
      desc: equipDesc,
      hpBonus: equipHpBonus,
      armor: equipArmor,
      damageDice: equipDamageDice,
      strBonus: equipStrBonus,
      dexBonus: equipDexBonus,
    }]);
    setEquipName("");
    setEquipCount(1);
    setEquipDesc("");
    setEquipHpBonus(0);
    setEquipArmor(0);
    setEquipDamageDice("");
    setEquipStrBonus(0);
    setEquipDexBonus(0);
  }
};

  const deleteEquipment = (id: number) => {
    setEquipmentList((prev: Equipment[]) => prev.filter(e => e.id !== id));
  };

  const resetAllSkills = () => {
    setBaseSkills(BASE_SKILLS_INITIAL);
    setCustomSkills([]);
    const totalJob = adjustedEdu * 2;
    const totalHobby = int * 2;
    setJobSkillPointsRemaining(totalJob);
    setHobbySkillPointsRemaining(totalHobby);
    showToast("技能已重置", "success");
  };

  const buildCardFromState = (): CharacterCard | null => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "{}");
    if (!user.username) return null;
    return {
      id: cardId || Date.now().toString(),
      name,
      age: age.toString(),
      sex: gender,
      job: selectedJob.name === "自定义职业" ? (confirmedCustomJobName || "自定义职业") : selectedJob.name,
      confirmedCustomJobName: selectedJob.name === "自定义职业" ? confirmedCustomJobName || "" : selectedJob.name,
      str: adjustedStr,
      con: adjustedCon,
      siz: adjustedSiz,
      dex: adjustedDex,
      cha: adjustedCha,
      int,
      pow,
      edu: adjustedEdu,
      luck: luck!,
      owner: user.username,
      createdAt: new Date().toISOString(),
      baseSkills: baseSkills.map(s => ({ name: s.name, value: s.initial + s.jobAllocated + s.hobbyAllocated, initial: s.initial, jobAllocated: s.jobAllocated, hobbyAllocated: s.hobbyAllocated })),
      customSkills: customSkills.map(s => ({ name: s.name, value: s.initial + s.jobAllocated + s.hobbyAllocated, initial: s.initial, jobAllocated: s.jobAllocated, hobbyAllocated: s.hobbyAllocated })),
      equipmentList: equipmentList,
      jobAvatar: selectedJob.avatarColor || "#3a9ea5",
    };
  };

  const handleExport = () => {
    if (!name.trim()) { showToast("请先创建角色", "error"); return; }
    const card = buildCardFromState();
    if (!card) { showToast("请先登录", "error"); return; }
    exportCharacterCardAsJson(card);
    showToast("角色卡已导出", "success");
  };

  const saveAndGoToCharacterList = () => {
    if (!name.trim()) { showToast("请输入角色姓名", "error"); return; }
    if (luck === null) { showToast("请先投掷幸运值！", "error"); return; }
    if (!ageRuleApplied) { showToast("请先应用年龄规则！", "error"); return; }

    if (jobSkillPointsRemaining > 0) {
      showToast(`职业技能点剩余 ${jobSkillPointsRemaining}，必须全部分配完毕！`, "error");
      return;
    }
    if (hobbySkillPointsRemaining > 0) {
      showToast(`兴趣技能点剩余 ${hobbySkillPointsRemaining}，必须全部分配完毕！`, "error");
      return;
    }

    if (attributeMode === 'manual') {
      if (totalAttributes !== TOTAL_MAX_POINT) {
        showToast(`属性总和必须为${TOTAL_MAX_POINT}点！当前总和：${totalAttributes}`, "error");
        return;
      }
    }

    const card = buildCardFromState();
    if (!card) { showToast("请先登录", "error"); navigate("/login"); return; }

    saveCharacterCard(card);
    localStorage.removeItem("character_draft");
    showToast("角色卡创建成功！", "success");
    navigate("/character");
  };

  const calcDeriveAttr = () => {
    const hp = Math.ceil((adjustedCon + adjustedSiz) / 10);
    const sum = adjustedStr + adjustedSiz;
    let db = "0", build = 0;
    if (sum <= 64) { db = "-2"; build = -2; }
    else if (sum <= 84) { db = "-1"; build = -1; }
    else if (sum <= 124) { db = "0"; build = 0; }
    else if (sum <= 164) { db = "+1d4"; build = 1; }
    else if (sum <= 204) { db = "+1d6"; build = 2; }
    else { db = "+2d6"; build = 3; }

    let mov = 8;
    if (adjustedDex < adjustedStr && adjustedDex < adjustedSiz) mov = 7;
    if (adjustedDex > adjustedStr && adjustedDex > adjustedSiz) mov = 9;
    mov = Math.max(1, mov + ageAdjustment.movAdjustment);

    return { hp, san: pow, mp: pow, db, build, mov };
  };
  const derive = calcDeriveAttr();

  const getSkillTotal = (skill: Skill) => skill.initial + skill.jobAllocated + skill.hobbyAllocated;

  // 步骤导航
  const nextStep = () => {
    if (currentStep === 0) {
      // 已选择职业，直接进入下一步
      setCurrentStep(prev => Math.min(5, prev + 1));
      return;
    }
    if (currentStep === 1 && !name.trim()) return showToast("请至少输入角色名", "error");
    if (currentStep === 2) {
      if (!ageRuleApplied) return showToast("请先应用年龄规则", "error");
      if (luck === null) return showToast("请投掷幸运值", "error");
    }
    setCurrentStep(prev => Math.min(5, prev + 1));
  };

  const prevStep = () => setCurrentStep(prev => Math.max(0, prev - 1));

  const steps = [
    { num: 0, title: "职业", icon: <Briefcase className="w-4 h-4" /> },
    { num: 1, title: "信息", icon: <User className="w-4 h-4" /> },
    { num: 2, title: "属性", icon: <Activity className="w-4 h-4" /> },
    { num: 3, title: "技能", icon: <Target className="w-4 h-4" /> },
    { num: 4, title: "装备", icon: <Shield className="w-4 h-4" /> },
  ];

  // 生成职业立绘样式
  const getJobAvatarStyle = (color?: string): React.CSSProperties => ({
    background: `linear-gradient(135deg, ${color || '#3a9ea5'} 0%, ${color || '#3a9ea5'}88 100%)`,
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  });

  return (
    <>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />
      <div className="ark-page-content">
        <div className="py-8 px-4 w-full">
          <div className="max-w-5xl mx-auto space-y-6">
            <h1 className="ark-title text-3xl text-center flex items-center justify-center gap-2">
              <BookOpen className="w-8 h-8" /> COC 7th 角色卡编辑
            </h1>

            {/* 步骤进度条 */}
            <div className="flex items-center justify-center gap-2 mb-8">
              {steps.map((step, idx) => (
                <div key={step.num} className="flex items-center gap-2">
                  <button
                    className={`flex items-center gap-1 px-3 py-1.5 rounded text-sm font-medium transition-all ${
                      currentStep === step.num
                        ? "bg-[#3a9ea5] text-white"
                        : currentStep > step.num
                        ? "bg-[#3a9ea5]/30 text-[#5bb8c0]"
                        : "bg-gray-800 text-gray-500"
                    }`}
                    onClick={() => {
                      if (step.num <= currentStep || (step.num === 1 && name.trim())) {
                        setCurrentStep(step.num);
                      }
                    }}
                  >
                    {step.icon}
                    {step.title}
                  </button>
                  {idx < steps.length - 1 && (
                    <ChevronRight className="w-4 h-4 text-gray-600" />
                  )}
                </div>
              ))}
            </div>

            {/* 步骤 0：选择职业 */}
            {currentStep === 0 && (
              <Card className="ark-card">
                <CardHeader>
                  <CardTitle className="ark-title text-xl flex items-center gap-2"><Briefcase className="w-5 h-5" />选择职业</CardTitle>
                  <p className="text-xs text-gray-400 mt-2">
                    {moduleJobs.length > 0 ? "当前模组提供的职业列表" : "请选择调查员职业"}
                  </p>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {moduleJobs.map((job, idx) => (
                      <div
                        key={job.name}
                        className={`p-3 rounded-lg cursor-pointer border transition-all ${
                          selectedJob.name === job.name
                            ? 'border-[#5bb8c0] bg-[#3a9ea5]/20'
                            : 'border-gray-700 bg-black/30 hover:border-gray-500'
                        }`}
                        onClick={() => setSelectedJob(job)}
                      >
                        <div className="w-full h-24 mb-2 rounded overflow-hidden" style={getJobAvatarStyle(job.avatarColor)}>
                          <User className="w-6 h-6 text-white/50" />
                        </div>
                        <div className="text-sm text-[#e5e5e5] text-center font-medium">{job.name}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 步骤 1：基本信息（移除职业选择，改为显示已选职业） */}
            {currentStep === 1 && (
              <Card className="ark-card">
                <CardHeader><CardTitle className="ark-title text-xl flex items-center gap-2"><User className="w-5 h-5" />角色信息</CardTitle></CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1">
                    <Label className="ark-label">角色名</Label>
                    <Input className="ark-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="输入角色名" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="ark-label flex items-center gap-1"><Calendar className="w-3 h-3" />年龄 ({AGE_MIN}-{AGE_MAX}岁)</Label>
                    <Input className="ark-input" type="number" min={AGE_MIN} max={AGE_MAX} value={age} onChange={(e) => setAge(Number(e.target.value) || 20)} onBlur={() => setAge(Math.max(AGE_MIN, Math.min(AGE_MAX, age)))} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="ark-label flex items-center gap-1"><VenusAndMars className="w-3 h-3" />性别</Label>
                    <Input className="ark-input" value={gender} onChange={(e) => setGender(e.target.value)} placeholder="男/女/其他" />
                  </div>
                  {/* 显示已选职业 */}
                  <div className="md:col-span-3 flex flex-col gap-1 mt-2">
                    <Label className="ark-label">已选职业</Label>
                    <div className="ark-input flex items-center text-[#e5e5e5] text-sm p-2">
                      {selectedJob.name}
                    </div>
                  </div>
                  <div className="md:col-span-3 flex flex-col gap-1 mt-2">
                    <Label className="ark-label flex items-center gap-1"><PenLine className="w-3 h-3" />背景故事</Label>
                    <Textarea className="ark-input" rows={3} value={story} onChange={(e) => setStory(e.target.value)} />
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 步骤 2：属性分配（不变） */}
            {currentStep === 2 && (
              <>
                {/* 年龄规则修正卡片 */}
                <Card className={`ark-card ${ageRuleApplied ? "border-green-500/50" : ""}`}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="ark-title text-xl flex items-center gap-2"><Clock className="w-5 h-5" />年龄规则修正（COC7e官方）</CardTitle>
                    <div className="flex gap-2">
                      <button className="ark-btn-primary" onClick={applyAgeRules} disabled={ageRuleApplied}>应用年龄规则</button>
                      <button className="ark-btn-outline flex items-center gap-1 text-red-400" onClick={resetAgeRules}><RefreshCw className="w-3 h-3" /> 重置</button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="p-3 bg-black/30 border border-gray-700">
                      <h4 className="font-medium text-[#4deeea] flex items-center gap-1"><Info className="w-4 h-4" />当前年龄组：{getAgeGroup(age)}</h4>
                      <ul className="list-disc list-inside text-sm mt-2 text-[#e5e5e5] space-y-1">
                        {ageAdjustment.eduChecks > 0 && <li>教育增强检定：{ageAdjustment.eduChecks}次</li>}
                        {ageAdjustment.physicalDeduction > 0 && <li>物理属性(STR/CON/DEX)总减值：{ageAdjustment.physicalDeduction}点</li>}
                        {ageAdjustment.chaDeduction > 0 && <li>魅力(CHA)减值：{ageAdjustment.chaDeduction}点</li>}
                        {ageAdjustment.strSizDeduction > 0 && <li>力量+体型合计减值：{ageAdjustment.strSizDeduction}点</li>}
                        {ageAdjustment.eduDeduction > 0 && <li>教育(EDU)减值：{ageAdjustment.eduDeduction}点</li>}
                        {ageAdjustment.luckReroll && <li>幸运值可投掷2次并选择较高值</li>}
                        {ageAdjustment.movAdjustment !== 0 && <li>移动速度调整：{ageAdjustment.movAdjustment > 0 ? `+${ageAdjustment.movAdjustment}` : ageAdjustment.movAdjustment}</li>}
                      </ul>
                    </div>

                    {ageAdjustment.eduChecks > 0 && (
                      <div className="border border-gray-700 p-3">
                        <h4 className="font-medium text-[#4deeea] mb-2 flex items-center gap-1"><TrendingUp className="w-4 h-4" />教育增强检定（剩余{ageAdjustment.eduChecks - eduCheckResults.length}次）</h4>
                        <div className="flex gap-2 items-center">
                          <button className="ark-btn-primary" onClick={performEduCheck} disabled={eduCheckResults.length >= ageAdjustment.eduChecks}>
                            <Dice6 className="w-4 h-4 mr-1" /> 进行教育检定
                          </button>
                          {eduCheckResults.length > 0 && (
                            <div className="text-sm text-[#e5e5e5]">
                              结果：{eduCheckResults.map((res, i) => (
                                <span key={i} className={res > 0 ? "text-green-400" : res < 0 ? "text-red-400" : "text-gray-400"}>
                                  {res > 0 ? `+${res}` : res}
                                </span>
                              ))} | 总计：{totalEduBonus > 0 ? `+${totalEduBonus}` : totalEduBonus}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {ageAdjustment.physicalDeduction > 0 && (
                      <div className="border border-gray-700 p-3">
                        <h4 className="font-medium text-[#4deeea] mb-2">物理属性减值分配（需分配{ageAdjustment.physicalDeduction}点，已分配{totalPhysicalDeduction}点）</h4>
                        <div className="grid grid-cols-3 gap-4">
                          {[
                            { label: "力量(STR)", key: 'str', value: physicalDeduction.str },
                            { label: "体质(CON)", key: 'con', value: physicalDeduction.con },
                            { label: "敏捷(DEX)", key: 'dex', value: physicalDeduction.dex }
                          ].map((attr) => (
                            <div key={attr.key} className="text-center">
                              <div className="text-sm text-[#e5e5e5]">{attr.label}</div>
                              <div className="flex items-center justify-center gap-2 my-1">
                                <button className="w-8 h-8 bg-red-900/80 hover:bg-red-800 text-white flex items-center justify-center" onClick={() => adjustPhysicalDeduction(attr.key as 'str' | 'con' | 'dex', -5)} disabled={attr.value <= 0}>-</button>
                                <span className="text-xl font-bold text-[#e5e5e5] w-10">{attr.value}</span>
                                <button className="w-8 h-8 ark-btn-primary flex items-center justify-center" onClick={() => adjustPhysicalDeduction(attr.key as 'str' | 'con' | 'dex', 5)} disabled={totalPhysicalDeduction >= ageAdjustment.physicalDeduction}>+</button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {ageRuleApplied && (
                      <div className="p-3 bg-green-900/20 border border-green-500/30 text-center">
                        <span className="font-medium text-green-400 flex items-center justify-center gap-1"><Check className="w-4 h-4" /> 年龄规则已应用！</span>
                        <p className="text-sm mt-1 text-[#e5e5e5]">所有属性调整已生效，技能点已自动计算</p>
                        <p className="text-sm mt-1 text-[#e5e5e5]">职业技能点：{adjustedEdu * 2} | 兴趣技能点：{int * 2}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* 属性面板 */}
                <Card className="ark-card">
                  <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
                    <CardTitle className="ark-title text-xl flex items-center gap-2"><Activity className="w-5 h-5" />属性面板（COC7th标准）{ageRuleApplied ? "(已应用年龄修正)" : ""}</CardTitle>
                    <div className="flex gap-2 flex-wrap items-center">
                      <button className={attributeMode === 'manual' ? "ark-btn-primary" : "ark-btn-outline"} onClick={() => setAttributeMode('manual')}><PenLine className="w-4 h-4 mr-1" /> 手动填写</button>
                      <button className={attributeMode === 'dice' ? "ark-btn-primary" : "ark-btn-outline"} onClick={() => setAttributeMode('dice')}><Dice6 className="w-4 h-4 mr-1" /> 骰子投掷</button>
                      
                      {attributeMode === 'dice' && (
                        <button className="ark-btn-primary" onClick={rollAllAttributes} disabled={diceRollCount >= DICE_ROLL_MAX_COUNT}>
                          一键投掷全部属性（剩余{remainRollCount}次）
                        </button>
                      )}

                      <button className="ark-btn-primary" onClick={rollLuckValue} disabled={luckRolled && !(ageAdjustment.luckReroll && luckRolls.length < 2)}>
                        <Dice6 className="w-4 h-4 mr-1" /> {luckRolled ? (ageAdjustment.luckReroll && luckRolls.length < 2 ? "再投幸运值" : "幸运值已投掷") : "投掷幸运值"}
                      </button>
                    </div>
                  </CardHeader>

                  {luckResult && (
                    <div className="mx-6 mb-4 p-3 bg-[#4deeea]/10 border border-[#4deeea]/30 text-center font-medium text-[#4deeea] flex items-center justify-center gap-2">
                      <Star className="w-4 h-4" /> {luckResult}
                    </div>
                  )}

                  {attributeMode === 'manual' && (
                    <div className="mx-6 mb-2 text-center font-bold text-[#e5e5e5]">
                      属性总和：<span className={totalAttributes === TOTAL_MAX_POINT ? "text-green-400" : "text-red-400"}>{totalAttributes} / {TOTAL_MAX_POINT}</span>
                      {!canAddMorePoint && <span className="ml-2 text-orange-400">已满点，仅可下调属性</span>}
                    </div>
                  )}
                  
                  <CardContent className="grid grid-cols-2 md:grid-cols-3 gap-6">
                    {[
                      { label: "力量", value: str, setter: setStr, min: NORMAL_ATTR_MIN, adjusted: adjustedStr },
                      { label: "体质", value: con, setter: setCon, min: NORMAL_ATTR_MIN, adjusted: adjustedCon },
                      { label: "敏捷", value: dex, setter: setDex, min: NORMAL_ATTR_MIN, adjusted: adjustedDex },
                      { label: "智力", value: int, setter: setInt, min: NORMAL_ATTR_MIN },
                      { label: "意志", value: pow, setter: setPow, min: NORMAL_ATTR_MIN },
                      { label: "魅力", value: cha, setter: setCha, min: NORMAL_ATTR_MIN, adjusted: adjustedCha },
                      { label: "体型", value: siz, setter: setSiz, min: SPECIAL_ATTR_MIN, adjusted: adjustedSiz },
                      { label: "教育", value: edu, setter: setEdu, min: SPECIAL_ATTR_MIN, adjusted: adjustedEdu },
                    ].map((item, i) => (
                      <div key={i} className="flex flex-col items-center gap-2 p-2 bg-black/30 border border-gray-700">
                        <Label className="text-lg font-medium text-[#e5e5e5]">{item.label}</Label>
                        <div className="flex flex-col items-center">
                          <Input 
                            className="w-24 text-center text-lg font-bold ark-input" 
                            style={{ textAlign: 'center' }}
                            type="number" 
                            value={item.value} 
                            disabled={attributeMode === 'dice'}
                            onChange={(e) => { const val = Number(e.target.value); val >= 0 && val <= SINGLE_ATTR_MAX && item.setter(val); }}
                            onBlur={() => validateAndFixAttribute(item.value, item.min, item.setter)}
                          />
                          {ageRuleApplied && item.adjusted !== undefined && item.adjusted !== item.value && (
                            <span className="text-xs text-red-400">调整后：{item.adjusted}</span>
                          )}
                        </div>
                      </div>
                    ))}

                    <div className="flex flex-col items-center gap-2 p-2 bg-[#4deeea]/10 border border-[#4deeea]/30">
                      <Label className="text-lg font-medium text-[#4deeea]">幸运值</Label>
                      <Input 
                        className="w-24 text-center text-lg font-bold bg-black/30 border-gray-600 text-[#e5e5e5]" 
                        type="number" 
                        value={luck ?? ""} 
                        disabled 
                        readOnly 
                        placeholder="未投掷"
                      />
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {/* 步骤 3：技能加点（不变） */}
            {currentStep === 3 && (
              <Card className="ark-card">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="ark-title text-xl flex items-center gap-2"><Target className="w-5 h-5" />技能加点（COC7e 规则）</CardTitle>
                  <button className="ark-btn-outline flex items-center gap-1" onClick={resetAllSkills}><RefreshCw className="w-3 h-3" /> 重置全部技能</button>
                </CardHeader>
                <CardContent className="space-y-8">
                  <div className="p-3 bg-black/30 border border-gray-700 text-sm text-[#e5e5e5]">
                    <p className="font-medium text-[#4deeea] mb-1 flex items-center gap-1"><HelpCircle className="w-4 h-4" /> COC7e 技能分配规则</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>职业技能点仅可分配给基础技能</li>
                      <li>兴趣技能点可分配给基础技能和自定义技能</li>
                      <li>技能值不可低于初始值，最高为99%</li>
                      <li>所有技能点必须全部分配完毕才能保存角色卡</li>
                    </ul>
                  </div>

                  <div className="flex justify-center gap-4">
                    <button className={selectedSkillType === 'job' ? "ark-btn-primary w-36" : "ark-btn-outline w-36"} onClick={() => setSelectedSkillType('job')}>职业技能点</button>
                    <button className={selectedSkillType === 'hobby' ? "ark-btn-primary w-36" : "ark-btn-outline w-36"} onClick={() => setSelectedSkillType('hobby')}>兴趣技能点</button>
                  </div>

                  <div className="flex gap-6 justify-center">
                    <div className="w-1/3 max-w-xs">
                      <div className="flex justify-between text-sm mb-1 text-[#e5e5e5]"><span>职业技能点</span><span className={`font-bold ${jobSkillPointsRemaining === 0 ? "text-green-400" : "text-[#4deeea]"}`}>{jobSkillPointsRemaining === 0 ? "已用完" : `${jobSkillPointsRemaining} / ${adjustedEdu * 2}`}</span></div>
                      <div className="w-full bg-gray-700 rounded-full h-3"><div className="bg-[#4deeea] h-3 rounded-full transition-all" style={{ width: `${(jobSkillPointsRemaining / (adjustedEdu * 2 || 1)) * 100}%` }} /></div>
                    </div>
                    <div className="w-1/3 max-w-xs">
                      <div className="flex justify-between text-sm mb-1 text-[#e5e5e5]"><span>兴趣技能点</span><span className={`font-bold ${hobbySkillPointsRemaining === 0 ? "text-green-400" : "text-[#4deeea]"}`}>{hobbySkillPointsRemaining === 0 ? "已用完" : `${hobbySkillPointsRemaining} / ${int * 2}`}</span></div>
                      <div className="w-full bg-gray-700 rounded-full h-3"><div className="bg-purple-500 h-3 rounded-full transition-all" style={{ width: `${(hobbySkillPointsRemaining / (int * 2 || 1)) * 100}%` }} /></div>
                    </div>
                  </div>

                  {/* 职业加成按钮 */}
                  {Object.keys(selectedJob.bonus).length > 0 && hobbySkillPointsRemaining > 0 && (
                    <div className="flex justify-center">
                      <button
                        className="ark-btn-outline text-sm flex items-center gap-2 text-[#5bb8c0] border-[#5bb8c0]/50 hover:bg-[#3a9ea5]/20"
                        onClick={() => {
                          const bonuses = selectedJob.bonus;
                          let totalApplied = 0;
                          for (const [skillName, bonus] of Object.entries(bonuses)) {
                            const skill = baseSkills.find(s => s.name === skillName);
                            if (!skill) continue;
                            const current = skill.initial + skill.jobAllocated + skill.hobbyAllocated;
                            const available = 99 - current;
                            const toApply = Math.min(bonus, available, hobbySkillPointsRemaining - totalApplied);
                            if (toApply <= 0) continue;
                            const remainder = toApply % 5;
                            const adjustedApply = remainder > 0 ? toApply - remainder : toApply;
                            if (adjustedApply <= 0) continue;
                            updateSkillPoints(skill.id, 'hobby', adjustedApply, true);
                            totalApplied += adjustedApply;
                          }
                          if (totalApplied > 0) {
                            showToast(`已应用职业加成，共分配${totalApplied}点`, "success");
                          } else {
                            showToast("无法应用职业加成（点数不足或已达上限）", "error");
                          }
                        }}
                      >
                        <Sparkles className="w-4 h-4" /> 应用职业加成
                      </button>
                    </div>
                  )}

                  {/* 基础技能 */}
                  <div>
                    <h3 className="font-medium text-[#4deeea] mb-3 border-l-4 border-[#4deeea] pl-3">基础技能</h3>
                    <div className="space-y-2">
                      {baseSkills.map((skill, idx) => {
                        const skillTotal = getSkillTotal(skill);
                        const canDecrement = selectedSkillType === 'job' ? skill.jobAllocated >= 5 : skill.hobbyAllocated >= 5;
                        const canIncrement = selectedSkillType === 'job' ? jobSkillPointsRemaining >= 5 : hobbySkillPointsRemaining >= 5;
                        return (
                          <div 
                            key={skill.id} 
                            className="flex items-center justify-between p-2 bg-black/30 border border-gray-700 list-item-animate"
                            style={{ animationDelay: `${idx * 0.03}s` }}
                          >
                            <div className="flex-1">
                              <div className="font-medium text-[#e5e5e5]">{skill.name}</div>
                              <div className="text-xs text-gray-400">初始值：{skill.initial}%</div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="w-24 text-right">
                                <span className="text-lg font-mono font-bold text-[#e5e5e5]">{skillTotal}%</span>
                              </div>
                              <div className="flex gap-1">
                                <button className="w-7 h-7 border border-[#4deeea]/50 bg-transparent hover:bg-[#4deeea]/20 text-[#4deeea]" onClick={() => updateSkillPoints(skill.id, selectedSkillType, -5, false)} disabled={!canDecrement}><Minus className="w-4 h-4" /></button>
                                <button className="w-7 h-7 border border-[#4deeea] bg-[#4deeea]/20 hover:bg-[#4deeea]/40 text-[#4deeea]" onClick={() => updateSkillPoints(skill.id, selectedSkillType, 5, false)} disabled={!canIncrement}><Plus className="w-4 h-4" /></button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 自定义技能 */}
                  <div className="border-t border-gray-700 pt-6">
                    <h3 className="font-medium text-[#4deeea] mb-3 border-l-4 border-purple-500 pl-3">自定义技能（仅兴趣点）</h3>
                    <div className="flex gap-2 mb-4">
                      <Input className="ark-input flex-1" placeholder="输入自定义技能名称" value={customSkillName} onChange={(e) => setCustomSkillName(e.target.value)} />
                      <button className="ark-btn-primary" onClick={addCustomSkill}><Plus className="w-4 h-4 mr-1" /> 添加</button>
                    </div>
                    <div className="space-y-2">
                      {customSkills.map((skill, idx) => {
                        const skillTotal = getSkillTotal(skill);
                        return (
                          <div 
                            key={skill.id} 
                            className="flex items-center justify-between p-2 bg-black/30 border border-gray-700 relative list-item-animate"
                            style={{ animationDelay: `${idx * 0.03}s` }}
                          >
                            <div className="flex-1">
                              <div className="font-medium text-[#e5e5e5]">{skill.name}</div>
                              <div className="text-xs text-gray-400">初始值：{skill.initial}%</div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="w-24 text-right">
                                <span className="text-lg font-mono font-bold text-[#e5e5e5]">{skillTotal}%</span>
                              </div>
                              <div className="flex gap-1">
                                <button className="w-7 h-7 border border-[#4deeea]/50 bg-transparent hover:bg-[#4deeea]/20 text-[#4deeea]" onClick={() => updateSkillPoints(skill.id, 'hobby', -5, true)} disabled={skill.hobbyAllocated < 5}><Minus className="w-4 h-4" /></button>
                                <button className="w-7 h-7 border border-[#4deeea] bg-[#4deeea]/20 hover:bg-[#4deeea]/40 text-[#4deeea]" onClick={() => updateSkillPoints(skill.id, 'hobby', 5, true)} disabled={hobbySkillPointsRemaining < 5}><Plus className="w-4 h-4" /></button>
                              </div>
                            </div>
                            <button className="absolute top-2 right-2 w-6 h-6 bg-red-900/80 hover:bg-red-800 text-white rounded-full" onClick={() => window.confirm("确定删除？") && deleteCustomSkill(skill.id)}><X className="w-3 h-3" /></button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 步骤 4：装备与完成（不变） */}
            {currentStep === 4 && (
              <>
                <Card className="ark-card">
                  <CardHeader><CardTitle className="ark-title text-xl flex items-center gap-2"><Shield className="w-5 h-5" />装备</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
  {/* 第一行：装备名 + 数量 + 描述 */}
  <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
    <Input className="ark-input" placeholder="装备名" value={equipName} onChange={(e) => setEquipName(e.target.value)} />
    <Input className="ark-input" type="number" min={1} value={equipCount} onChange={(e) => setEquipCount(Number(e.target.value))} />
    <Input className="ark-input md:col-span-2" placeholder="描述" value={equipDesc} onChange={(e) => setEquipDesc(e.target.value)} />
  </div>
  
  {/* 第二行：属性加成（折叠面板） */}
  <details className="border border-gray-700 rounded p-2">
    <summary className="text-xs text-gray-400 cursor-pointer">属性加成（可选）</summary>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
      <div>
        <Label className="text-xs text-gray-500">HP加成</Label>
        <Input className="ark-input h-7 text-xs" type="number" value={equipHpBonus} onChange={(e) => setEquipHpBonus(Number(e.target.value))} />
      </div>
      <div>
        <Label className="text-xs text-gray-500">护甲</Label>
        <Input className="ark-input h-7 text-xs" type="number" value={equipArmor} onChange={(e) => setEquipArmor(Number(e.target.value))} />
      </div>
      <div>
        <Label className="text-xs text-gray-500">伤害骰子</Label>
        <Input className="ark-input h-7 text-xs" placeholder="如 1d6" value={equipDamageDice} onChange={(e) => setEquipDamageDice(e.target.value)} />
      </div>
      <div>
        <Label className="text-xs text-gray-500">力量加成</Label>
        <Input className="ark-input h-7 text-xs" type="number" value={equipStrBonus} onChange={(e) => setEquipStrBonus(Number(e.target.value))} />
      </div>
      <div>
        <Label className="text-xs text-gray-500">敏捷加成</Label>
        <Input className="ark-input h-7 text-xs" type="number" value={equipDexBonus} onChange={(e) => setEquipDexBonus(Number(e.target.value))} />
      </div>
    </div>
  </details>
</div>
                    <button className="ark-btn-primary" onClick={addEquipment}><Plus className="w-4 h-4 mr-1" /> 添加装备</button>
                    <div className="max-h-60 overflow-y-auto border border-gray-700 p-2 space-y-2">
                      {equipmentList.map((e) => (
  <div key={e.id} className="p-3 border border-gray-700 flex justify-between items-center bg-black/30">
    <div>
      <span className="text-[#e5e5e5]">{e.name} ×{e.count}</span>
      <span className="text-xs text-gray-500 ml-2">| {e.desc}</span>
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
    <button className="ark-btn-outline text-xs" onClick={() => deleteEquipment(e.id)}><Trash2 className="w-3 h-3 mr-1" /> 删除</button>
  </div>
))}
                    </div>
                  </CardContent>
                </Card>

                <div className="text-center flex items-center justify-center gap-3">
                  <button className="ark-btn-primary px-10 py-6 text-lg flex items-center gap-2" onClick={saveAndGoToCharacterList}>
                    <Save className="w-5 h-5" /> 完成创建
                  </button>
                  <button className="ark-btn-outline px-6 py-6 text-base flex items-center gap-2" onClick={handleExport}>
                    <Download className="w-5 h-5" /> 导出JSON
                  </button>
                </div>
              </>
            )}

            {/* 步骤导航按钮 */}
            <div className="flex justify-between mt-6">
              <button
                className="ark-btn-outline flex items-center gap-1"
                onClick={prevStep}
                disabled={currentStep === 0}
              >
                <ChevronLeft className="w-4 h-4" /> 上一步
              </button>
              {currentStep < 4 && (
                <button
                  className="ark-btn-primary flex items-center gap-1"
                  onClick={nextStep}
                >
                  下一步 <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}