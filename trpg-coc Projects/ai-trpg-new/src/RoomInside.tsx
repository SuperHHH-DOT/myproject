import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Sword, BarChart2, Dice6, Crown, Users, Wrench } from "lucide-react";
import { getCharacterCardByOwner } from "./characterUtils";
import type { CharacterCard } from "./characterUtils";
import type { Equipment } from "./CharacterPage";
import type { User } from "@/types";
import { getRoomThemeClass, getRoomRuleset } from "@/data/themes";
import SkeletonLoader from "@/components/SkeletonLoader";
import { showToast } from "@/components/Toast";

import { useWebSocket } from "@/hooks/useWebSocket";
import { useRoomState } from "@/hooks/useRoomState";
import { useBattleState } from "@/hooks/useBattleState";
import { useChatMessages } from "@/hooks/useChatMessages";
import { useTurnOrder } from "@/hooks/useTurnOrder";
import { useDiceSystem } from "@/hooks/useDiceSystem";

import RoomHeader from "@/components/room/RoomHeader";
import ChatArea from "@/components/room/ChatArea";
import MemberList from "@/components/room/MemberList";
import KpControlPanel from "@/components/room/KpControlPanel";
import BattleStatusBar from "@/components/room/BattleStatusBar";
import TurnOrderPanel from "@/components/room/TurnOrderPanel";
import SettingsPanel from "@/components/room/SettingsPanel";
import CharacterModal from "@/components/room/CharacterModal";
import CharCreationDialog from "@/components/room/CharCreationDialog";
import PostGameStats from "@/components/room/PostGameStats";

import { COC_SCRIPT_LIST } from "@/types/room";
import { uploadModule as uploadModuleApi } from "@/services/api";
import { getCustomModules } from "@/data/modules";

export default function RoomInside() {
  const navigate = useNavigate();
  const { roomId } = useParams();
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const turnTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ===================== 用户验证 =====================
  const [currentUser] = useState<User | null>(() => {
    const user = localStorage.getItem("currentUser");
    if (!user) return null;
    try {
      return JSON.parse(user);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (!currentUser) navigate("/login");
  }, [currentUser, navigate]);

  // 自动上传自定义模组文本
  useEffect(() => {
    if (!roomId || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const moduleId = params.get("moduleId");
    if (!moduleId) return;
    const custom = getCustomModules().find(m => m.id === moduleId);
    if (custom?.rawText) {
      setModuleText(custom.rawText);
      uploadModuleApi(roomId, custom.rawText).catch(() => {});
    }
  }, [roomId, currentUser]);

  // ===================== WebSocket =====================
  const { sendMessage, addHandler, wsRef } = useWebSocket(roomId, currentUser);

  // ===================== 各种状态 Hooks =====================
  const { roomInfo, setRoomInfo, isLoading, isOwner, isKP } = useRoomState(
    roomId,
    currentUser,
    addHandler
  );

  const {
    battleStateMap,
    myState,
    changeBattleNum,
    initBattleState,
    resetBattleState,
    kpBatchSan,
    kpResetAll,
    sendAttack,
    addBattleHandler,
    setLocalStatus,
  } = useBattleState(currentUser, roomId, sendMessage, addHandler);

  const { chatList, sendChat } = useChatMessages(
    currentUser,
    roomId,
    sendMessage,
    addHandler
  );

  const { parseDiceExpression, rollSkillCheck } = useDiceSystem();

  // ===================== 工具函数 =====================
  const getCharacterCard = useCallback(
    (userName: string): CharacterCard | null => {
      const result = getCharacterCardByOwner(userName);
      if (Array.isArray(result)) return result.length > 0 ? result[0] : null;
      return result;
    },
    []
  );

  const getEquipmentBonuses = useCallback(
    (username: string) => {
      const char = getCharacterCard(username);
      if (!char?.equipmentList?.length) {
        return { hpBonus: 0, armor: 0, damageDice: "", strBonus: 0, dexBonus: 0 };
      }
      return (char.equipmentList as Equipment[]).reduce(
        (acc, e) => ({
          hpBonus: acc.hpBonus + (e.hpBonus || 0),
          armor: acc.armor + (e.armor || 0),
          damageDice: e.damageDice || acc.damageDice,
          strBonus: acc.strBonus + (e.strBonus || 0),
          dexBonus: acc.dexBonus + (e.dexBonus || 0),
        }),
        { hpBonus: 0, armor: 0, damageDice: "", strBonus: 0, dexBonus: 0 }
      );
    },
    [getCharacterCard]
  );

  const getSkillValueFromCharacter = useCallback(
    (character: CharacterCard | null, skillName: string): number => {
      if (!character) return 0;
      const mapping: Record<string, string> = { 图书馆: "图书馆使用" };
      const actualSkill = mapping[skillName] || skillName;
      const normalized = actualSkill.trim().toLowerCase();
      const findInList = (skills: { name?: string; value?: number; initial?: number }[] | undefined): number => {
        if (!skills) return 0;
        for (const s of skills) {
          if (s.name?.trim().toLowerCase() === normalized)
            return s.value ?? s.initial ?? 0;
        }
        return 0;
      };
      let value = findInList(character.baseSkills);
      if (value === 0) value = findInList(character.customSkills);
      return value;
    },
    []
  );

  const currentCharacterSkills = useMemo(() => {
    const card = getCharacterCard(currentUser?.username ?? "");
    if (!card) return [];
    const baseNames = (card.baseSkills || [])
      .map((s) => s.name)
      .filter(Boolean);
    const customNames = (card.customSkills || [])
      .map((s) => s.name)
      .filter(Boolean);
    return [...new Set([...baseNames, ...customNames])];
  }, [currentUser, getCharacterCard]);

  const equipmentBonuses = getEquipmentBonuses(currentUser?.username ?? "");
  const maxHp = (myState.maxHp || 10) + equipmentBonuses.hpBonus;
  const maxSan = myState.maxSan || 50;

  // ===================== 行动顺序 =====================
  const turnOrder = useTurnOrder(roomInfo, getCharacterCard, getEquipmentBonuses);

  // ===================== UI 状态 =====================
  const [chatMsg, setChatMsg] = useState("");
  const [showToolPanel, setShowToolPanel] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [kpPlotMsg, setKpPlotMsg] = useState("");
  const [kpNote, setKpNote] = useState("");
  const [moduleText, setModuleText] = useState("");
  const [diceAnimationEnabled, setDiceAnimationEnabled] = useState(() => {
    const saved = localStorage.getItem("dice_animation_enabled");
    return saved !== null ? saved === "true" : true;
  });
  const [isRollingDice, setIsRollingDice] = useState(false);
  const [showCharCreation, setShowCharCreation] = useState(false);
  const [showCharModal, setShowCharModal] = useState(false);
  const [viewTargetChar, setViewTargetChar] = useState<CharacterCard | null>(null);
  const [showPostGameStats, setShowPostGameStats] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<string>(
    () => JSON.parse(localStorage.getItem("coc_sidebar_tab") || '"battle"')
  );
  const [pendingCheckInfo, setPendingCheckInfo] = useState<{
    command: string;
    skillValue: number;
    difficulty: string;
    bonusDice: number;
    penaltyDice: number;
  } | null>(null);
  // Phase 11D: 追踪最近一次失败检定，支持孤注一掷
  const [pushableCheck, setPushableCheck] = useState<{
    skill: string;
    difficulty: string;
    bonusDice: number;
    penaltyDice: number;
  } | null>(null);
  // Phase 11E: 场景标签 + 地点
  const [sceneTags, setSceneTags] = useState<string[]>([]);
  const [sceneLocation, setSceneLocation] = useState("");
  // Phase 11E: 骰子历史
  const [diceHistory, setDiceHistory] = useState<{ time: string; result: string; detail: string }[]>([]);

  // 倒计时
  const [countDownTime, setCountDownTime] = useState(300);
  const [isCountRunning, setIsCountRunning] = useState(false);
  const [autoTurnTime, setAutoTurnTime] = useState(60);
  const [autoTurnRunning, setAutoTurnRunning] = useState(false);

  // 公告编辑
  const [editNotice, setEditNotice] = useState("");
  const [isEditNotice, setIsEditNotice] = useState(false);
  const [selectScript, setSelectScript] = useState("");

  // ===================== 初始化 =====================
  useEffect(() => {
    if (roomInfo) {
      setEditNotice(roomInfo.notice);
      setSelectScript(roomInfo.scriptName);
    }
  }, [roomInfo]);

  // 绑定战斗状态处理器
  useEffect(() => {
    const unsub = addBattleHandler();
    return unsub;
  }, [addBattleHandler]);

  // Phase E: 监听 AI 结构化检定请求
  useEffect(() => {
    const unsub = addHandler("check_request", (data: any) => {
      if (data.skill && data.target) {
        const char = getCharacterCard(currentUser?.username ?? "");
        const skillValue = getSkillValueFromCharacter(char, data.skill);
        setPendingCheckInfo({
          command: data.skill,
          skillValue: skillValue || data.target,
          difficulty: data.difficulty || "regular",
          bonusDice: data.bonus_dice || 0,
          penaltyDice: data.penalty_dice || 0,
        });
      }
    });
    return unsub;
  }, [addHandler, currentUser, getCharacterCard, getSkillValueFromCharacter]);

  // Phase 11E: 监听场景标签更新
  useEffect(() => {
    const unsub = addHandler("scene_tags", (data: any) => {
      if (data.tags) {
        setSceneTags(data.tags.split(",").map((t: string) => t.trim()).filter(Boolean));
      }
      if (data.location) setSceneLocation(data.location);
    });
    return unsub;
  }, [addHandler]);

  // ===================== 聊天相关 =====================
  const handleSendChat = useCallback(() => {
    const content = chatMsg;
    if (!content.trim() || !currentUser || !wsRef.current) return;
    if (wsRef.current.readyState !== WebSocket.OPEN) {
      showToast("未连接到服务器", "error");
      return;
    }
    sendChat(content);
    setChatMsg("");
  }, [chatMsg, currentUser, wsRef, sendChat]);

  // ===================== 骰子/检定 =====================
  const handleRollDice = useCallback(
    (expr: string) => {
      const result = parseDiceExpression(expr);
      if (!result) return;
      const msg = `【${currentUser?.username}】投掷 ${expr} = ${result.details}`;
      if (diceAnimationEnabled) {
        setIsRollingDice(true);
        setTimeout(() => {
          sendMessage({
            roomId,
            sender: currentUser?.username,
            nickname: currentUser?.username,
            message: msg,
            avatar: "?",
          });
          setIsRollingDice(false);
        }, 600);
      } else {
        sendMessage({
          roomId,
          sender: currentUser?.username,
          nickname: currentUser?.username,
          message: msg,
          avatar: "?",
        });
      }
    },
    [parseDiceExpression, currentUser, roomId, sendMessage, diceAnimationEnabled]
  );

  const handleRollSkill = useCallback(
    (skillName: string) => {
      if (!currentUser) return;
      let skillValue = 0;
      if (skillName === "理智") {
        skillValue = myState.san || 50;
      } else {
        const char = getCharacterCard(currentUser.username);
        skillValue = getSkillValueFromCharacter(char, skillName);
      }
      const resultMsg = rollSkillCheck(skillName, skillValue);
      const doSend = () => {
        sendMessage({
          roomId,
          sender: currentUser.username,
          nickname: currentUser.username,
          message: resultMsg,
          avatar: "?",
          type: "check_result",
          command: skillName,
          success: resultMsg.includes("成功"),
          roll: parseInt(resultMsg.match(/(\d+)\//)?.[1] || "0"),
          skillValue,
        });
      };
      if (diceAnimationEnabled) {
        setIsRollingDice(true);
        setTimeout(() => { doSend(); setIsRollingDice(false); }, 600);
      } else {
        doSend();
      }
    },
    [currentUser, myState, getCharacterCard, getSkillValueFromCharacter, rollSkillCheck, roomId, sendMessage, diceAnimationEnabled]
  );

  // 共享掷骰逻辑：提取为独立函数，供 handleRollCheck 和 handleExecutePending 复用
  const doCheckRoll = useCallback(
    (command: string, rawSkillValue: number, difficulty: string, bonusDice = 0, penaltyDice = 0) => {
      let effectiveTarget = rawSkillValue;
      if (difficulty === "hard") effectiveTarget = Math.floor(effectiveTarget / 2);
      else if (difficulty === "extreme") effectiveTarget = Math.floor(effectiveTarget / 5);
      // Phase 11B: 奖励骰/惩罚骰 — 掷两个十面骰取优/取劣
      const unit = Math.floor(Math.random() * 10);
      let tens = Math.floor(Math.random() * 10);
      if (bonusDice > 0 && penaltyDice === 0) {
        for (let i = 0; i < bonusDice; i++) {
          const extra = Math.floor(Math.random() * 10);
          if (extra < tens) tens = extra;
        }
      } else if (penaltyDice > 0 && bonusDice === 0) {
        for (let i = 0; i < penaltyDice; i++) {
          const extra = Math.floor(Math.random() * 10);
          if (extra > tens) tens = extra;
        }
      }
      const roll = tens * 10 + unit + 1;
      const success = roll <= effectiveTarget;
      const bpLabel = bonusDice > 0 ? ` [${bonusDice}奖励骰]` :
        penaltyDice > 0 ? ` [${penaltyDice}惩罚骰]` : "";
      const diffLabel = difficulty === "hard" ? "困难" :
        difficulty === "extreme" ? "极限" : "";
      const resultMsg = `【${command}${bpLabel}${diffLabel}检定】${roll}/${effectiveTarget} → ${success ? "成功" : "失败"}`;
      // Phase 11E: 记录骰子历史
      setDiceHistory((prev) => [
        { time: new Date().toLocaleTimeString(), result: `${roll}/${effectiveTarget}`, detail: resultMsg },
        ...prev,
      ].slice(0, 50));

      const doSend = () => {
        sendMessage({
          roomId,
          sender: currentUser?.username,
          nickname: currentUser?.username,
          message: resultMsg,
          avatar: "?",
          type: "check_result",
          command,
          success,
          roll,
          skillValue: effectiveTarget,
        });
      };
      if (diceAnimationEnabled) {
        setIsRollingDice(true);
        setTimeout(() => { doSend(); setIsRollingDice(false); }, 600);
      } else {
        doSend();
      }
      // Phase 11D: 失败时保留检定信息供孤注一掷
      if (!success) {
        setPushableCheck({ skill: command, difficulty, bonusDice, penaltyDice });
      } else {
        setPushableCheck(null);
      }
      setPendingCheckInfo(null);
    },
    [currentUser, roomId, sendMessage, diceAnimationEnabled]
  );

  const handleExecutePending = useCallback(() => {
    if (!pendingCheckInfo) return;
    doCheckRoll(pendingCheckInfo.command, pendingCheckInfo.skillValue, pendingCheckInfo.difficulty, pendingCheckInfo.bonusDice, pendingCheckInfo.penaltyDice);
  }, [pendingCheckInfo, doCheckRoll]);

  // Phase 11D: 孤注一掷 — 发送聊天消息触发 AI 重新检定
  const handlePushRoll = useCallback(() => {
    if (!pushableCheck || !currentUser || !roomId) return;
    const pushMsg = `我要孤注一掷！重新尝试${pushableCheck.skill}检定`;
    const cards = JSON.parse(localStorage.getItem("all_character_cards") || "[]");
    const character = cards.find((c: any) => c.owner === currentUser.username) || null;
    sendMessage({
      roomId,
      sender: currentUser.username,
      nickname: currentUser.username,
      message: pushMsg,
      avatar: "?",
      character,
      battleState: null,
    });
    setPushableCheck(null);
  }, [pushableCheck, currentUser, roomId, sendMessage]);

  // Phase E: 从 MessageBubble 检定卡片一键掷骰 (Phase 11B: +bp)
  const handleRollCheck = useCallback(
    (skill: string, target: number, difficulty: string, bonusDice = 0, penaltyDice = 0) => {
      const char = getCharacterCard(currentUser?.username ?? "");
      const skillValue = getSkillValueFromCharacter(char, skill);
      doCheckRoll(skill, skillValue || target, difficulty || "regular", bonusDice, penaltyDice);
    },
    [currentUser, getCharacterCard, getSkillValueFromCharacter, doCheckRoll]
  );

  // ===================== 房间操作 =====================
  const handleQuitRoom = useCallback(() => {
    if (!roomInfo || !currentUser) return;
    sendMessage({ type: "leave_room", roomId, username: currentUser.username });
    showToast("已退出房间", "info");
    navigate("/room");
  }, [roomInfo, currentUser, sendMessage, roomId, navigate]);

  const handleDisbandRoom = useCallback(() => {
    if (!confirm("⚠️ 危险操作！确定要解散整个房间吗？")) return;
    // 踢出所有成员后自己离开
    roomInfo?.members.forEach((m) => {
      if (m !== currentUser?.username) {
        sendMessage({ type: "kick_member", roomId, sender: currentUser?.username, target: m });
      }
    });
    sendMessage({ type: "leave_room", roomId, username: currentUser?.username });
    showToast("房间已解散", "info");
    navigate("/room");
  }, [roomInfo, currentUser, sendMessage, roomId, navigate]);

  const handleSwitchStatus = useCallback(() => {
    if (!isOwner || !roomInfo) return;
    sendMessage({
      type: "change_room_state",
      roomId,
      state: roomInfo.status === "waiting" ? 1 : 0,
      sender: currentUser?.username,
    });
  }, [isOwner, roomInfo, sendMessage, roomId, currentUser]);

  const handleKickMember = useCallback(
    (userName: string) => {
      if (!confirm(`⚠️ 确定要踢出成员【${userName}】吗？`)) return;
      sendMessage({
        type: "kick_member",
        roomId,
        sender: currentUser?.username,
        target: userName,
      });
    },
    [sendMessage, roomId, currentUser]
  );

  const handleAttack = useCallback(
    (targetUsername: string) => {
      const bonuses = getEquipmentBonuses(currentUser!.username);
      const damageDice = bonuses.damageDice || "1d6";
      sendAttack(targetUsername, damageDice);
      showToast(`向 ${targetUsername} 发起攻击！`, "info");
    },
    [currentUser, getEquipmentBonuses, sendAttack]
  );

  // ===================== KP 操作 =====================
  const handleKpRollAllDice = useCallback(() => {
    if (!isKP || !roomInfo) return;
    let msg = "【🔮 KP群骰全员检定】\n";
    roomInfo.members.forEach((name) => {
      const num = Math.floor(Math.random() * 100) + 1;
      let tip = "";
      if (num === 1) tip = " 🔥大成功";
      if (num === 100) tip = " 💀大失败";
      msg += `${name}：${num}${tip}\n`;
    });
    const doSend = () => {
      sendMessage({
        roomId,
        sender: "kp",
        nickname: "KP",
        message: msg,
        avatar: "?",
      });
    };
    if (diceAnimationEnabled) {
      setIsRollingDice(true);
      setTimeout(() => { doSend(); setIsRollingDice(false); }, 600);
    } else {
      doSend();
    }
  }, [isKP, roomInfo, sendMessage, roomId, diceAnimationEnabled]);

  const handleSendPlot = useCallback(() => {
    if (!isKP || !kpPlotMsg.trim()) return;
    const msg = `【📢 KP剧情播报】${kpPlotMsg}`;
    sendMessage({
      roomId,
      sender: "kp",
      nickname: "KP",
      message: msg,
      avatar: "?",
    });
    setKpPlotMsg("");
  }, [isKP, kpPlotMsg, sendMessage, roomId]);

  const handleUploadModule = useCallback(async () => {
    if (!roomId || !moduleText) return;
    try {
      await uploadModuleApi(roomId, moduleText);
      showToast("模组背景已更新", "success");
    } catch {
      showToast("上传失败", "error");
    }
  }, [roomId, moduleText]);

  const handleForceSwitchStatus = useCallback(() => {
    if (!isKP || !roomInfo) return;
    sendMessage({
      type: "change_room_state",
      roomId,
      state: roomInfo.status === "waiting" ? 1 : 0,
    });
  }, [isKP, roomInfo, sendMessage, roomId]);

  const handleKpOperate = useCallback(
    (username: string, field: "hp" | "san", num: number) => {
      if (!username || !isKP) return;
      changeBattleNum(username, field, num);
    },
    [isKP, changeBattleNum]
  );

  // ===================== 公告/剧本 =====================
  const handleSaveNotice = useCallback(() => {
    if (!roomInfo) return;
    setRoomInfo({ ...roomInfo, notice: editNotice });
    setIsEditNotice(false);
    sendMessage({
      type: "room_state",
      roomId,
      notice: editNotice,
    });
  }, [roomInfo, editNotice, setRoomInfo, sendMessage, roomId]);

  const handleSaveScript = useCallback(() => {
    if (!roomInfo) return;
    setRoomInfo({ ...roomInfo, scriptName: selectScript });
    sendMessage({
      type: "room_state",
      roomId,
      scriptName: selectScript,
    });
  }, [roomInfo, selectScript, setRoomInfo, sendMessage, roomId]);

  // ===================== 倒计时 =====================
  const formatTime = (s: number) => `${Math.floor(s / 60)}分${s % 60}秒`;

  const startCountDown = () => {
    if (isCountRunning) return;
    setIsCountRunning(true);
    timerRef.current = setInterval(() => {
      setCountDownTime((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          setIsCountRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const pauseCountDown = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsCountRunning(false);
  };

  const resetCountDown = () => {
    pauseCountDown();
    setCountDownTime(300);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (turnTimerRef.current) clearInterval(turnTimerRef.current);
    };
  }, []);

  // ===================== 自动轮换计时器 =====================
  const startAutoTurn = () => {
    if (autoTurnRunning || turnOrder.turnOrderList.length === 0) return;
    setAutoTurnRunning(true);
    let time = autoTurnTime;
    turnTimerRef.current = setInterval(() => {
      time--;
      if (time <= 0) {
        clearInterval(turnTimerRef.current!);
        setAutoTurnRunning(false);
        turnOrder.nextTurn();
      }
    }, 1000);
  };

  const stopAutoTurn = () => {
    if (turnTimerRef.current) clearInterval(turnTimerRef.current);
    setAutoTurnRunning(false);
  };

  // ===================== 战斗状态便捷操作 =====================
  const handleSetFullHp = useCallback(() => {
    if (!currentUser) return;
    sendMessage({
      type: "battle_update",
      roomId,
      player: currentUser.username,
      field: "hp",
      change: maxHp - myState.hp,
    });
  }, [currentUser, roomId, sendMessage, maxHp, myState.hp]);

  const handleSetFullSan = useCallback(() => {
    if (!currentUser) return;
    sendMessage({
      type: "battle_update",
      roomId,
      player: currentUser.username,
      field: "san",
      change: maxSan - myState.san,
    });
  }, [currentUser, roomId, sendMessage, maxSan, myState.san]);

  // ===================== 查看角色卡 =====================
  const handleViewChar = useCallback(
    (userName: string) => {
      const char = getCharacterCard(userName);
      if (!char) {
        showToast(`未找到用户「${userName}」的角色卡数据！`, "error");
        return;
      }
      setViewTargetChar(char);
      setShowCharModal(true);
    },
    [getCharacterCard]
  );

  // ===================== 渲染 =====================
  if (isLoading || !currentUser) return <SkeletonLoader />;
  if (!roomInfo) return null;

  const hasCharacter = !!getCharacterCard(currentUser.username);

  const themeClass = getRoomThemeClass(getRoomRuleset(roomInfo?.scriptName));

  return (
    <div className={themeClass}>
      <div className="ark-page-bg" />
      <div className="ark-hex-texture" />

      <div className="ark-page-content">
        <div className="w-full h-full flex flex-col p-4 lg:p-6">
          {/* 顶部房间信息 */}
          <RoomHeader
            roomInfo={roomInfo}
            isOwner={isOwner}
            onSwitchStatus={handleSwitchStatus}
            onDisband={handleDisbandRoom}
            onQuit={handleQuitRoom}
            onToggleSettings={() => setShowSettings(!showSettings)}
            sceneTags={sceneTags}
            sceneLocation={sceneLocation}
          />

          {/* 设置浮窗 */}
          {showSettings && (
            <SettingsPanel
              diceAnimationEnabled={diceAnimationEnabled}
              onToggleDiceAnimation={() => {
                const newVal = !diceAnimationEnabled;
                setDiceAnimationEnabled(newVal);
                localStorage.setItem("dice_animation_enabled", String(newVal));
              }}
              onClose={() => setShowSettings(false)}
            />
          )}

          {/* 主内容区 */}
          <div className="flex gap-6 flex-1 min-h-0">
            {/* 左侧标签页面板 */}
            <div className="w-64 flex-shrink-0 flex flex-col min-h-0">
              {/* 标签栏 */}
              <div className="flex gap-0 mb-2">
                {isKP && (
                  <button
                    onClick={() => { setSidebarTab("kp"); localStorage.setItem("coc_sidebar_tab", JSON.stringify("kp")); }}
                    className={`flex-1 py-2 text-xs font-medium transition-colors flex items-center justify-center gap-1
                      ${sidebarTab === "kp" ? "ark-card border-b-0 text-[#c9a96e]" : "text-gray-500 hover:text-gray-300"}`}
                  >
                    <Crown className="w-3.5 h-3.5" /> KP
                  </button>
                )}
                <button
                  onClick={() => { setSidebarTab("battle"); localStorage.setItem("coc_sidebar_tab", JSON.stringify("battle")); }}
                  className={`flex-1 py-2 text-xs font-medium transition-colors flex items-center justify-center gap-1
                    ${sidebarTab === "battle" ? "ark-card border-b-0 text-[#c9a96e]" : "text-gray-500 hover:text-gray-300"}`}
                >
                  <Sword className="w-3.5 h-3.5" /> 战斗
                </button>
                <button
                  onClick={() => { setSidebarTab("members"); localStorage.setItem("coc_sidebar_tab", JSON.stringify("members")); }}
                  className={`flex-1 py-2 text-xs font-medium transition-colors flex items-center justify-center gap-1
                    ${sidebarTab === "members" ? "ark-card border-b-0 text-[#c9a96e]" : "text-gray-500 hover:text-gray-300"}`}
                >
                  <Users className="w-3.5 h-3.5" /> 成员
                </button>
                <button
                  onClick={() => { setSidebarTab("tools"); localStorage.setItem("coc_sidebar_tab", JSON.stringify("tools")); }}
                  className={`flex-1 py-2 text-xs font-medium transition-colors flex items-center justify-center gap-1
                    ${sidebarTab === "tools" ? "ark-card border-b-0 text-[#c9a96e]" : "text-gray-500 hover:text-gray-300"}`}
                >
                  <Wrench className="w-3.5 h-3.5" /> 工具
                </button>
              </div>

              {/* 面板内容区 */}
              <div className="ark-card p-4 flex-1 overflow-y-auto min-h-0">
                {/* KP 控制台 */}
                {sidebarTab === "kp" && isKP && (
                  <KpControlPanel
                    kpPlotMsg={kpPlotMsg}
                    onKpPlotMsgChange={setKpPlotMsg}
                    onSendPlot={handleSendPlot}
                    onRollAllDice={handleKpRollAllDice}
                    onBatchSan={kpBatchSan}
                    onResetAll={kpResetAll}
                    onForceSwitchStatus={handleForceSwitchStatus}
                    moduleText={moduleText}
                    onModuleTextChange={setModuleText}
                    onUploadModule={handleUploadModule}
                    kpNote={kpNote}
                    onKpNoteChange={setKpNote}
                    roomInfo={roomInfo}
                    onKpOperate={handleKpOperate}
                  />
                )}

                {/* 战斗状态 */}
                {sidebarTab === "battle" && (
                  <div className="space-y-4">
                    <BattleStatusBar
                      myState={myState}
                      maxHp={maxHp}
                      maxSan={maxSan}
                      equipmentBonuses={equipmentBonuses}
                      onChangeHp={(d) =>
                        changeBattleNum(currentUser?.username, "hp", d)
                      }
                      onChangeSan={(d) =>
                        changeBattleNum(currentUser?.username, "san", d)
                      }
                      onSetFullHp={handleSetFullHp}
                      onSetFullSan={handleSetFullSan}
                      onBuffChange={(v) => setLocalStatus(currentUser?.username, "tempBuff", v)}
                      onDebuffChange={(v) => setLocalStatus(currentUser?.username, "tempDebuff", v)}
                      onInit={initBattleState}
                      onReset={resetBattleState}
                    />
                    <div className="border-t border-[#c9a96e]/20 pt-4">
                      <TurnOrderPanel
                        turnOrderList={turnOrder.turnOrderList}
                        nowTurnIndex={turnOrder.nowTurnIndex}
                        autoTurnTime={autoTurnTime}
                        autoTurnRunning={autoTurnRunning}
                        onAutoTurnTimeChange={setAutoTurnTime}
                        onStartAutoTurn={startAutoTurn}
                        onStopAutoTurn={stopAutoTurn}
                        onNextTurn={turnOrder.nextTurn}
                        onMoveUp={turnOrder.moveUp}
                        onMoveDown={turnOrder.moveDown}
                        onRemove={turnOrder.removeItem}
                        onAddAll={turnOrder.addAllMembers}
                        onSortByDex={turnOrder.sortByDex}
                        onSortByPow={turnOrder.sortByPow}
                        onClear={turnOrder.clearAll}
                      />
                    </div>
                  </div>
                )}

                {/* 成员列表 */}
                {sidebarTab === "members" && (
                  <div className="space-y-3">
                    <MemberList
                      roomInfo={roomInfo}
                      currentUser={currentUser}
                      isOwner={isOwner}
                      battleStateMap={battleStateMap}
                      onViewChar={handleViewChar}
                      onKick={handleKickMember}
                      onAttack={handleAttack}
                      onShowCharCreation={() => setShowCharCreation(true)}
                      hasCharacter={hasCharacter}
                    />
                    <button
                      className="w-full ark-btn-primary text-xs flex items-center justify-center gap-1"
                      onClick={() => setShowPostGameStats(true)}
                    >
                      <BarChart2 className="w-3 h-3" /> 战后统计
                    </button>
                  </div>
                )}

                {/* 房间工具 */}
                {sidebarTab === "tools" && (
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <h4 className="text-xs text-[#8a7a6a]">房间公告</h4>
                        {isOwner && (
                          <button
                            className="text-xs text-gray-500 hover:text-[#c9a96e]"
                            onClick={() => setIsEditNotice(!isEditNotice)}
                          >
                            {isEditNotice ? "取消" : "编辑"}
                          </button>
                        )}
                      </div>
                      {isEditNotice && isOwner ? (
                        <div className="mt-2 space-y-2">
                          <textarea
                            value={editNotice}
                            onChange={(e) => setEditNotice(e.target.value)}
                            rows={2}
                            className="text-xs ark-input w-full"
                          />
                          <button
                            className="w-full ark-btn-primary text-xs py-1.5"
                            onClick={handleSaveNotice}
                          >
                            保存
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-[#8a7a6a] mt-1">
                          {roomInfo.notice || "暂无公告"}
                        </p>
                      )}
                    </div>

                    {isOwner && (
                      <div>
                        <h4 className="text-xs text-[#8a7a6a] mb-1">选择剧本</h4>
                        <select
                          value={selectScript}
                          onChange={(e) => setSelectScript(e.target.value)}
                          className="w-full bg-black/30 border border-[#c9a96e]/20 text-gray-300 p-1.5 text-xs"
                        >
                          {COC_SCRIPT_LIST.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        <button
                          className="w-full ark-btn-primary text-xs py-1.5 mt-1"
                          onClick={handleSaveScript}
                        >
                          确定
                        </button>
                      </div>
                    )}

                    <div>
                      <h4 className="text-xs text-[#8a7a6a] mb-1">全局行动倒计时</h4>
                      <div className="text-center text-xl font-bold text-[#c9a96e] mb-2">
                        {formatTime(countDownTime)}
                      </div>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          placeholder="秒"
                          value={countDownTime}
                          onChange={(e) => setCountDownTime(Math.max(0, Number(e.target.value)))}
                          className="flex-1 h-7 text-xs ark-input"
                          disabled={isCountRunning}
                        />
                        <button
                          className="ark-btn-outline text-xs px-2"
                          onClick={() => setCountDownTime(60)}
                          disabled={isCountRunning}
                        >
                          1分
                        </button>
                        <button
                          className="ark-btn-outline text-xs px-2"
                          onClick={() => setCountDownTime(120)}
                          disabled={isCountRunning}
                        >
                          2分
                        </button>
                      </div>
                      <div className="flex gap-1 mt-1.5">
                        <button
                          className="flex-1 ark-btn-primary text-xs"
                          onClick={startCountDown}
                          disabled={isCountRunning}
                        >
                          开始
                        </button>
                        <button
                          className="flex-1 ark-btn-outline text-xs"
                          onClick={pauseCountDown}
                        >
                          暂停
                        </button>
                        <button
                          className="ark-btn-outline text-xs text-red-400"
                          onClick={resetCountDown}
                        >
                          重置
                        </button>
                      </div>
                    </div>

                    {/* Phase 11E: 骰子历史 */}
                    <div>
                      <h4 className="text-xs text-[#8a7a6a] mb-2">
                        掷骰记录
                        {diceHistory.length > 0 && (
                          <span className="text-gray-600 ml-1">({diceHistory.length})</span>
                        )}
                      </h4>
                      {diceHistory.length > 0 ? (
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {diceHistory.slice(0, 20).map((entry, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between text-[10px] py-1 px-2 rounded bg-black/20"
                            >
                              <span className="text-gray-500 w-12 shrink-0">{entry.time}</span>
                              <span className="text-[#c9a96e] font-mono font-bold w-14 text-center shrink-0">
                                {entry.result}
                              </span>
                              <span className="text-gray-400 truncate ml-2">{entry.detail}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[10px] text-gray-600">暂无记录</p>
                      )}
                      {diceHistory.length > 0 && (
                        <button
                          className="text-[10px] text-gray-500 hover:text-red-400 mt-1"
                          onClick={() => setDiceHistory([])}
                        >
                          清空记录
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 聊天区域 */}
            <ChatArea
              chatList={chatList}
              chatMsg={chatMsg}
              onChatMsgChange={setChatMsg}
              onSend={handleSendChat}
              currentUser={currentUser}
              showToolPanel={showToolPanel}
              onToggleToolPanel={() => setShowToolPanel(!showToolPanel)}
              currentCharacterSkills={currentCharacterSkills}
              pendingCheckInfo={pendingCheckInfo}
              onRollSkill={handleRollSkill}
              onRollDice={handleRollDice}
              onExecutePending={handleExecutePending}
              onDismissPending={() => setPendingCheckInfo(null)}
              onRollCheck={handleRollCheck}
              pushableCheck={pushableCheck}
              onPushRoll={handlePushRoll}
              onDismissPushable={() => setPushableCheck(null)}
            />
          </div>
        </div>

        {/* 角色卡弹窗 */}
        {showCharModal && viewTargetChar && (
          <CharacterModal
            character={viewTargetChar}
            onClose={() => setShowCharModal(false)}
          />
        )}

        {/* 角色创建弹窗 */}
        {showCharCreation && (
          <CharCreationDialog
            roomInfo={roomInfo}
            currentUser={currentUser}
            onMembersChange={(members) =>
              setRoomInfo({ ...roomInfo, members })
            }
            onClose={() => setShowCharCreation(false)}
          />
        )}

        {/* 骰子动画 */}
        {isRollingDice && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50">
            <div className="bg-black/90 p-8 shadow-2xl border border-[#3a9ea5]/50 flex flex-col items-center ark-card">
              <div className="relative w-32 h-32">
                <div className="absolute inset-0 animate-ping rounded-full bg-primary-dim/30" />
                <Dice6 className="relative w-full h-full text-primary animate-spin-slow" />
              </div>
              <p className="mt-6 text-primary text-sm font-mono tracking-wider animate-pulse-glow">
                掷骰中...
              </p>
            </div>
          </div>
        )}

        {/* 战后统计弹窗 */}
        {showPostGameStats && (
          <PostGameStats
            chatList={chatList}
            onClose={() => setShowPostGameStats(false)}
          />
        )}
      </div>
    </div>
  );
}
