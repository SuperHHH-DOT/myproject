import { Component } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

type Props = {
  children: ReactNode;
};

type State = {
  hasError: boolean;
  error: Error | null;
};

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error("[ErrorBoundary]", error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-black flex items-center justify-center z-[100]">
          <div className="text-center px-6 max-w-md ark-card p-8">
            <AlertTriangle className="w-16 h-16 text-red-400 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-[#e5e5e5] mb-2">页面加载异常</h2>
            <p className="text-gray-400 text-sm mb-1">
              {this.state.error?.message || "未知渲染错误"}
            </p>
            <p className="text-gray-500 text-xs mb-6">
              请尝试刷新页面，或返回首页
            </p>
            <div className="flex gap-3 justify-center">
              <button
                className="px-5 py-2 bg-[#3a9ea5] hover:bg-[#2d7a7f] text-white rounded-lg flex items-center gap-2 text-sm"
                onClick={() => window.location.reload()}
              >
                <RefreshCw className="w-4 h-4" /> 刷新页面
              </button>
              <button
                className="px-5 py-2 ark-btn-outline text-sm"
                onClick={() => { window.location.href = "/"; }}
              >
                返回首页
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
