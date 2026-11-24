import { RoleGate } from "@/components/shared/role-gate";
import { KanbanPipelineBoard } from "@/features/clients/components/kanban-pipeline-board";
import { getKanbanPipelineData } from "@/services/automation.service";

export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  const data = await getKanbanPipelineData();
  return (
    <RoleGate permission="leads:view">
      <KanbanPipelineBoard {...data} />
    </RoleGate>
  );
}

