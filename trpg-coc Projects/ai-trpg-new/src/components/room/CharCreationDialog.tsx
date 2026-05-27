import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User } from "lucide-react";
import { showToast } from "@/components/Toast";
import { saveCharacterCard } from "@/characterUtils";
import type { CharacterCard } from "@/characterUtils";
import { getModuleJobs } from "@/data/modules";

type Props = {
  roomInfo: { moduleId?: string; roomId?: string };
  currentUser: { username: string } | null;
  onMembersChange: (members: string[]) => void;
  onClose: () => void;
};

export default function CharCreationDialog({
  roomInfo,
  currentUser,
  onClose,
}: Props) {
  const [step, setStep] = useState<"job" | "info">("job");
  const [selectedJob, setSelectedJob] = useState<{
    name: string;
    avatarColor?: string;
  } | null>(null);
  const [charName, setCharName] = useState("");
  const [charAge, setCharAge] = useState(20);
  const [charGender, setCharGender] = useState("");
  const handleCreate = () => {
    if (!charName.trim() || !selectedJob) {
      showToast("请填写角色名并选择职业", "error");
      return;
    }
    if (!currentUser || !roomInfo) return;

    const card: CharacterCard = {
      id: Date.now().toString(),
      name: charName,
      age: charAge.toString(),
      sex: charGender,
      job: selectedJob.name,
      confirmedCustomJobName: selectedJob.name,
      str: 50, con: 50, siz: 50, dex: 50, cha: 50, int: 50, pow: 50, edu: 50,
      luck: 50,
      owner: currentUser.username,
      createdAt: new Date().toISOString(),
      baseSkills: [],
      customSkills: [],
      equipmentList: [],
      jobAvatar: selectedJob.avatarColor || "#3a9ea5",
    };

    saveCharacterCard(card);
    onClose();
    showToast("角色创建成功！", "success");
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
      <div className="ark-card w-full max-w-md">
        <h3 className="ark-title text-xl mb-4">
          {step === "job" ? "选择职业" : "填写基本信息"}
        </h3>
        {step === "job" && (
          <div className="space-y-4">
            <p className="text-sm text-gray-400">当前模组提供的职业</p>
            <div className="grid grid-cols-2 gap-3">
              {getModuleJobs(roomInfo?.moduleId).map((job) => (
                <div
                  key={job.name}
                  className={`p-3 rounded-lg cursor-pointer border transition-all ${
                    selectedJob?.name === job.name
                      ? "border-[#5bb8c0] bg-[#3a9ea5]/20"
                      : "border-gray-700 bg-black/30 hover:border-gray-500"
                  }`}
                  onClick={() => {
                    setSelectedJob(job);
                    setStep("info");
                  }}
                >
                  <div
                    className="w-full h-20 mb-2 rounded"
                    style={{
                      background: `linear-gradient(135deg, ${job.avatarColor || "#3a9ea5"} 0%, ${job.avatarColor || "#3a9ea5"}88 100%)`,
                    }}
                  >
                    <User className="w-6 h-6 text-white/40 mx-auto mt-4" />
                  </div>
                  <div className="text-sm text-[#e5e5e5] text-center">
                    {job.name}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {step === "info" && (
          <div className="space-y-4">
            <div>
              <Label className="ark-label">角色名</Label>
              <Input
                className="ark-input"
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
              />
            </div>
            <div>
              <Label className="ark-label">年龄</Label>
              <Input
                className="ark-input"
                type="number"
                value={charAge}
                onChange={(e) => setCharAge(Number(e.target.value))}
              />
            </div>
            <div>
              <Label className="ark-label">性别</Label>
              <Input
                className="ark-input"
                value={charGender}
                onChange={(e) => setCharGender(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <button
                className="flex-1 ark-btn-outline"
                onClick={() => setStep("job")}
              >
                返回
              </button>
              <button
                className="flex-1 ark-btn-primary"
                onClick={handleCreate}
              >
                完成创建
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
