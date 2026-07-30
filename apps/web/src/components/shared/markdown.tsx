import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

interface MarkdownProps {
  children: string;
  className?: string;
}

/**
 * Safe markdown renderer (react-markdown escapes HTML by default — no
 * dangerouslySetInnerHTML, so user content cannot inject scripts).
 */
export function Markdown({ children, className }: MarkdownProps) {
  return (
    <div className={cn('prose-devflow', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  );
}
