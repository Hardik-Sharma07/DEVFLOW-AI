'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  MessageSquare,
  Settings,
  User,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { StatusDot } from '@/components/shared/meta-badges';
import { searchService } from '@/services/misc.service';
import { useDebounce } from '@/hooks/use-debounce';
import { useUiStore } from '@/store/ui-store';

const QUICK_LINKS = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Projects', href: '/projects', icon: FolderKanban },
  { label: 'My Tasks', href: '/my-tasks', icon: CheckSquare },
  { label: 'AI Assistant', href: '/ai', icon: Bot },
  { label: 'Settings', href: '/settings', icon: Settings },
];

/** Global ⌘K search across projects, tasks, comments and people. */
export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen } = useUiStore();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 250);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setCommandOpen(!useUiStore.getState().commandOpen);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [setCommandOpen]);

  const { data: results, isFetching } = useQuery({
    queryKey: ['search', debouncedQuery],
    queryFn: () => searchService.global(debouncedQuery),
    enabled: commandOpen && debouncedQuery.trim().length >= 2,
  });

  const go = (href: string) => {
    setCommandOpen(false);
    setQuery('');
    router.push(href);
  };

  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
      <CommandInput
        placeholder="Search projects, tasks, comments, people…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>{isFetching ? 'Searching…' : 'No results found.'}</CommandEmpty>

        {results?.projects.length ? (
          <CommandGroup heading="Projects">
            {results.projects.map((project) => (
              <CommandItem key={project.id} value={`project-${project.id}-${project.name}`} onSelect={() => go(`/projects/${project.id}`)}>
                <span className="flex h-5 w-5 items-center justify-center rounded" style={{ backgroundColor: `${project.color}22`, color: project.color }}>
                  <FolderKanban className="h-3 w-3" />
                </span>
                {project.name}
                {project.isArchived && <span className="ml-auto text-xs text-muted-foreground">archived</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {results?.tasks.length ? (
          <CommandGroup heading="Tasks">
            {results.tasks.map((task) => (
              <CommandItem
                key={task.id}
                value={`task-${task.id}-${task.title}`}
                onSelect={() => go(`/projects/${task.project.id}?task=${task.id}`)}
              >
                <StatusDot status={task.status} />
                <span className="truncate">{task.title}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">{task.project.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {results?.comments.length ? (
          <CommandGroup heading="Comments">
            {results.comments.map((comment) => (
              <CommandItem
                key={comment.id}
                value={`comment-${comment.id}`}
                onSelect={() => go(`/projects/${comment.task.projectId}?task=${comment.task.id}`)}
              >
                <MessageSquare className="text-muted-foreground" />
                <span className="truncate">{comment.body}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">{comment.task.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {results?.users.length ? (
          <CommandGroup heading="People">
            {results.users.map((user) => (
              <CommandItem key={user.id} value={`user-${user.id}-${user.name}`} onSelect={() => go('/projects')}>
                <User className="text-muted-foreground" />
                {user.name}
                <span className="ml-auto text-xs text-muted-foreground">{user.email}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        <CommandSeparator />
        <CommandGroup heading="Go to">
          {QUICK_LINKS.map((link) => (
            <CommandItem key={link.href} value={`nav-${link.label}`} onSelect={() => go(link.href)}>
              <link.icon className="text-muted-foreground" />
              {link.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
