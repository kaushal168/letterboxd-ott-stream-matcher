import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-16 bg-slate-50 dark:bg-gray-950 text-slate-900 dark:text-gray-100 relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-[-15%] left-[-10%] w-[45vw] h-[45vw] min-w-[360px] min-h-[360px] blur-[100px] rounded-full bg-blue-300/35 dark:bg-blue-600/20" />
        <div className="absolute bottom-[-15%] right-[-10%] w-[45vw] h-[45vw] min-w-[360px] min-h-[360px] blur-[100px] rounded-full bg-purple-300/35 dark:bg-purple-600/20" />
      </div>

      <div className="relative z-10 max-w-md w-full text-center rounded-2xl border p-8 bg-white/85 dark:bg-gray-900/85 border-gray-200 dark:border-gray-800 shadow-xl backdrop-blur-md">
        <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 text-2xl mb-4">
          🎬
        </span>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400 mb-2">
          404 • Reel Missing
        </p>
        <h1 className="text-2xl font-bold tracking-tight mb-2">Page not found</h1>
        <p className="text-sm text-slate-500 dark:text-gray-400 mb-6">
          That scene didn&apos;t make the final cut. Head back to CineFind to check where your
          Letterboxd watchlist is streaming.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors shadow-sm"
        >
          Return to CineFind
        </Link>
      </div>
    </div>
  );
}
