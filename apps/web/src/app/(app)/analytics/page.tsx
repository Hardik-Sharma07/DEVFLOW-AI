'use client';

import { PageHeader } from '@/components/shared/page-header';
import { ProjectAnalytics } from '@/features/analytics/project-analytics';

export default function AnalyticsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Analytics"
        description="Burn-down, velocity, productivity and completion across all your projects"
      />
      <ProjectAnalytics />
    </div>
  );
}
