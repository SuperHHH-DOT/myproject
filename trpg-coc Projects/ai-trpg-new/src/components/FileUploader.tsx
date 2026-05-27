import { useState, useRef, useCallback } from "react";
import { Upload, FileText, Loader2 } from "lucide-react";
import { validateModuleFile, extractTextFromFile } from "@/services/fileParser";

type Props = {
  onTextExtracted: (text: string, fileName: string) => void;
  onError: (error: string) => void;
  accept?: string;
  maxSizeMB?: number;
};

export default function FileUploader({ onTextExtracted, onError, accept = ".docx,.pdf", maxSizeMB = 20 }: Props) {
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    const validation = validateModuleFile(file);
    if (!validation.valid) {
      onError(validation.error!);
      return;
    }
    setFileName(file.name);
    setIsExtracting(true);
    try {
      const text = await extractTextFromFile(file);
      if (!text) {
        onError("未能提取到文本内容，请检查文件是否有效");
        return;
      }
      setPreview(text.slice(0, 500));
      onTextExtracted(text, file.name);
    } catch {
      onError("文件解析失败，请检查文件是否损坏");
    } finally {
      setIsExtracting(false);
    }
  }, [onTextExtracted, onError]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  }, [processFile]);

  return (
    <div className="space-y-3">
      <div
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          isDragging
            ? "border-[#5bb8c0] bg-[#5bb8c0]/10"
            : "border-gray-600 hover:border-gray-400"
        }`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={handleChange}
        />
        {isExtracting ? (
          <div className="flex flex-col items-center gap-2 text-gray-400">
            <Loader2 className="w-8 h-8 animate-spin" />
            <span className="text-sm">正在提取文本...</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-gray-400">
            <Upload className="w-8 h-8" />
            <span className="text-sm">
              拖拽 .docx / .pdf 文件到这里，或点击选择
            </span>
            <span className="text-xs text-gray-500">
              最大 {maxSizeMB}MB
            </span>
          </div>
        )}
      </div>

      {fileName && preview && (
        <div className="ark-card p-3 text-xs">
          <div className="flex items-center gap-2 text-gray-300 mb-1">
            <FileText className="w-3 h-3" />
            <span>{fileName}</span>
          </div>
          <p className="text-gray-500 leading-relaxed line-clamp-4">
            {preview}
            {preview.length >= 500 && "..."}
          </p>
        </div>
      )}
    </div>
  );
}
