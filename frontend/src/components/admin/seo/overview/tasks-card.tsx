import { CircleCheck, ListChecks } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { InsightList } from '@/components/admin/kit/insight-list';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { number } from '@/lib/format';
import type { SeoTask } from '@/types/seo';

const FIRST = 4;
const TONES = { high: 'bad', medium: 'warn', low: 'info' } as const;

/** "No description: 90" */
export const taskTitle = ({ title, count }: SeoTask) => (count === null ? title : `${title}: ${number(count)}`);

interface TasksCardProps {
  tasks: SeoTask[];
  showsAll: boolean;
  onShowAll: (on: boolean) => void;
}

/** What to do next, the largest effect first, each with the way to the page that solves it. */
export const TasksCard = ({ tasks, showsAll, onShowAll }: TasksCardProps) => (
  <ChartCard
    title="What to do next"
    icon={<ListChecks />}
    help="Everything the checks of this section have found. The step with the largest effect comes first."
    flush
    footer={
      tasks.length > FIRST && (
        <Button variant="ghost" size="sm" className="-my-1.5 -ml-3" aria-expanded={showsAll} onClick={() => onShowAll(!showsAll)}>
          {showsAll ? 'Show only the first steps' : `Show all ${number(tasks.length)} steps`}
        </Button>
      )
    }
  >
    {tasks.length ? (
      <InsightList label="What to do next" items={(showsAll ? tasks : tasks.slice(0, FIRST)).map((task) => ({ key: task.code, tone: TONES[task.effect], title: taskTitle(task), text: task.why, href: task.href }))} />
    ) : (
      <EmptyState compact icon={<CircleCheck />} title="Nothing to do at the moment" text="As soon as a check finds something worth doing, it is listed here." className="my-auto" />
    )}
  </ChartCard>
);
