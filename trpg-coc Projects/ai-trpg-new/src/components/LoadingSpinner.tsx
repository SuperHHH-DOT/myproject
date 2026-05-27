export default function LoadingSpinner() {
  return (
    <div className="w-full h-screen flex flex-col items-center justify-center gap-4 bg-slate-900">
      <div className="loading-dice"></div>
      <p className="text-amber-300 text-lg animate-pulse-glow">加载中...</p>
    </div>
  );
}