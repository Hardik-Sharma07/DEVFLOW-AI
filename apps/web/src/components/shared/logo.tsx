import Link from 'next/link';
import { Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LogoProps {
  href?: string;
  collapsed?: boolean;
  className?: string;
}

export function Logo({ href = '/', collapsed = false, className }: LogoProps) {
  return (
    <Link href={href} className={cn('flex items-center gap-2 font-semibold', className)}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
        <Zap className="h-4 w-4" />
      </span>
      {!collapsed && (
        <span className="text-[15px] tracking-tight">
          DevFlow <span className="text-primary">AI</span>
        </span>
      )}
    </Link>
  );
}
