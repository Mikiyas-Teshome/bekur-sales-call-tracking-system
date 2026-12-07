import { notFound } from "next/navigation";
import { ClientDetail } from "@/features/clients/components/client-detail";
import { getLeadDetail, getClientAssignmentHistory } from "@/services/clients.service";
import { getCallHistoryView } from "@/services/calls.service";
import { getVisitHistoryView } from "@/services/visits.service";
import { listClientFollowUps } from "@/services/follow-ups.service";
import { listActiveUsersForSelect } from "@/services/team.service";
import { listLeadActivities, listMessageTemplates } from "@/services/suite-ops.service";
import { listFollowUpCadences } from "@/services/performance.service";
import { getDataSource } from "@/db/data-source";
import { Client } from "@/entities";

export default async function ClientDetailPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;

  const detail = await getLeadDetail(clientId);
  if (!detail) notFound();

  const dataSource = await getDataSource();
  const [callHistory, visitHistory, assignmentHistory, followUps, reps, activities, templates, cadences, rawClient] = await Promise.all([
    getCallHistoryView(detail.clientId),
    getVisitHistoryView(detail.clientId),
    getClientAssignmentHistory(detail.clientId),
    listClientFollowUps(detail.clientId),
    listActiveUsersForSelect(),
    listLeadActivities(detail.clientId),
    listMessageTemplates(),
    listFollowUpCadences(),
    dataSource.getRepository(Client).findOne({ where: { id: detail.clientId }, relations: { tags: true } }),
  ]);

  return (
    <ClientDetail
      lead={detail.lead}
      callHistory={callHistory}
      visitHistory={visitHistory}
      assignmentHistory={assignmentHistory}
      followUps={followUps}
      reps={reps}
      activities={activities}
      templates={templates}
      cadences={cadences.map((c) => ({ id: c.id, name: c.name, description: c.description, stepCount: c.steps.length }))}
      tags={(rawClient?.tags ?? []).map((t) => ({ id: t.id, name: t.name }))}
      enrichment={{
        clinicType: rawClient?.clinicType ?? null,
        branchCount: rawClient?.branchCount ?? null,
        city: rawClient?.city ?? null,
        subCity: rawClient?.subCity ?? null,
        currentSoftware: rawClient?.currentSoftware ?? null,
        priority: rawClient?.priority ?? ("Warm" as never),
        expectedDealValue: rawClient?.expectedDealValue ?? null,
        mrrValue: rawClient?.mrrValue ?? null,
        setupFee: rawClient?.setupFee ?? null,
        expectedCloseDate: rawClient?.expectedCloseDate ?? null,
        lossReason: rawClient?.lossReason ?? null,
        email: rawClient?.email ?? null,
      }}
      firstContactDate={detail.firstContactDate}
    />
  );
}
