// src/components/CocUi.tsx
// 克苏鲁暗黑风格 通用UI组件（所有页面共用）
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
// ✅ 修正：ReactNode 改为 仅类型导入
import type { ReactNode } from "react";

// 1. 主卡片（统一圆角、阴影、底色）
export function CocCard({ 
  children, 
  className = "" 
}: { 
  children: ReactNode; 
  className?: string 
}) {
  return (
    <Card 
      className={`bg-slate-800/90 border-amber-700/50 shadow-xl rounded-xl ${className}`}
    >
      {children}
    </Card>
  );
}

// 2. 卡片头部（统一分割线、内边距）
export function CocCardHeader({ 
  children, 
  className = "" 
}: { 
  children: ReactNode; 
  className?: string 
}) {
  return (
    <CardHeader 
      className={`pb-3 border-b border-amber-900/30 ${className}`}
    >
      {children}
    </CardHeader>
  );
}

// 3. 卡片标题（统一暗金色）
export function CocCardTitle({ children }: { children: ReactNode }) {
  return (
    <CardTitle className="text-lg text-amber-300">
      {children}
    </CardTitle>
  );
}

// 4. 卡片内容（统一文字颜色）
export function CocCardContent({ children }: { children: ReactNode }) {
  return (
    <CardContent className="text-amber-100 pt-4">
      {children}
    </CardContent>
  );
}

// 5. 主按钮（暗金色）
export function CocPrimaryBtn({ 
  children, 
  onClick, 
  size = "default" 
}: { 
  children: ReactNode; 
  onClick?: () => void; 
  size?: "sm" | "default" | "lg" | "icon" 
}) {
  return (
    <Button 
      size={size} 
      className="bg-amber-700 hover:bg-amber-600 text-white"
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

// 6. 危险按钮（红色，删除用）
export function CocDangerBtn({ 
  children, 
  onClick, 
  size = "default" 
}: { 
  children: ReactNode; 
  onClick?: () => void; 
  size?: "sm" | "default" | "lg" | "icon" 
}) {
  return (
    <Button 
      variant="destructive"
      size={size} 
      className="bg-red-900 hover:bg-red-800 text-white"
      onClick={onClick}
    >
      {children}
    </Button>
  );
}