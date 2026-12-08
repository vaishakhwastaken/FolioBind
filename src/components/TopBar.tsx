import { Plus } from 'lucide-react';
import { routeForView } from '../lib/seoRoutes';
import type { AppView } from '../lib/types';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onAddFiles: () => void;
  hasMergedOutput: boolean;
}

export function TopBar({
  activeView,
  onSelectView,
  onAddFiles,
}: TopBarProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'combiner', label: 'Combiner' },
    { id: 'converter', label: 'Converter' },
    { id: 'compressor', label: 'Compressor' },
    { id: 'preview', label: 'Output Preview' },
    { id: 'formats', label: 'Guide' },
  ];

  const handleLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    view: AppView,
  ) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onSelectView(view);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand logo + wordmark */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, 'combiner')}
          className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 rounded"
        >
          <img
            src="/foliobind.svg"
            alt=""
            aria-hidden="true"
            width={28}
            height={28}
            className="h-7 w-7 rounded-md shrink-0"
          />
          <span>FolioBind</span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            const href = routeForView(item.id)?.path;
            const className = `relative py-5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              isActive
                ? 'text-slate-950 font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`;

            if (href) {
              return (
                <a
                  key={item.id}
                  href={href}
                  onClick={(e) => handleLinkClick(e, item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={className}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700"
                    />
                  )}
                </a>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={className}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onAddFiles}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Files
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile"
        className="flex md:hidden items-center justify-between gap-1 overflow-x-auto border-t border-slate-100 px-3 py-1.5"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          const href = routeForView(item.id)?.path;
          const className = `rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            isActive
              ? 'bg-slate-100 text-slate-950'
              : 'text-slate-600 hover:text-slate-900'
          }`;

          if (href) {
            return (
              <a
                key={item.id}
                href={href}
                onClick={(e) => handleLinkClick(e, item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={className}
              >
                {item.label}
              </a>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={className}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
