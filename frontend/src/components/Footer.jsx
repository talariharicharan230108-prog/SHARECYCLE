import { Link } from 'react-router-dom';
import { Recycle } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 font-semibold text-slate-700">
          <Recycle className="h-4 w-4 text-brand-600" />
          ShareCycle — Why Buy When You Can Borrow?
        </div>
        <div className="flex items-center gap-5">
          <Link to="/items" className="hover:text-brand-700">
            Browse
          </Link>
          <Link to="/dashboard" className="hover:text-brand-700">
            Dashboard
          </Link>
          <span>B.Tech AIML Academic Project</span>
        </div>
      </div>
    </footer>
  );
}
