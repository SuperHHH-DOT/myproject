export default function SkeletonLoader() {
  return (
    <div className="w-full h-screen bg-slate-950 flex items-center justify-center">
      <div className="space-y-4 w-64">
        <div className="h-4 bg-slate-700 rounded animate-pulse"></div>
        <div className="h-4 bg-slate-700 rounded w-5/6 animate-pulse"></div>
        <div className="h-4 bg-slate-700 rounded w-4/6 animate-pulse"></div>
        <div className="h-32 bg-slate-700 rounded mt-6 animate-pulse"></div>
        <div className="h-10 bg-slate-700 rounded w-1/2 animate-pulse"></div>
      </div>
    </div>
  );
}