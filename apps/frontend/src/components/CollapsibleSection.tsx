import { useState, type ReactNode } from 'react';

interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: string;
  iconSlot?: ReactNode;
  defaultOpen?: boolean;
  rightSlot?: ReactNode;
  children: ReactNode;
}

const CollapsibleSection = ({
  title,
  subtitle,
  badge,
  icon,
  iconSlot,
  defaultOpen = false,
  rightSlot,
  children,
}: CollapsibleSectionProps) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section className="rounded-2xl border border-purple-200/60 dark:border-white/12 bg-white/85 dark:bg-[#1E1940]/90 backdrop-blur-md shadow-sm transition-all">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((v) => !v);
          }
        }}
        className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-5 md:py-4 cursor-pointer select-none hover:bg-gray-50/70 dark:hover:bg-white/[0.03] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          {iconSlot ? (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center">{iconSlot}</div>
          ) : (
            icon && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <span className="material-symbols-outlined text-[20px]">{icon}</span>
              </div>
            )
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm md:text-base font-semibold text-gray-900 dark:text-white truncate">
                {title}
              </h3>
              {badge && (
                <span className="rounded-full bg-gray-100 dark:bg-white/10 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-300 shrink-0">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {rightSlot && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center">
              {rightSlot}
            </div>
          )}
          <span
            className={`material-symbols-outlined text-[20px] text-gray-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-border-light dark:border-border-dark px-4 py-4 md:px-5 md:py-5">
          {children}
        </div>
      )}
    </section>
  );
};

export default CollapsibleSection;
