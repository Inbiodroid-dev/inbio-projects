import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import { RecurrenceSettings } from "@/components/project/recurrence/recurrence-settings";
import { SettingsPage } from "@/components/settings/settings-page";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/projects/$projectId/recurrences",
)({ component: RecurrenceSettingsRoute });

function RecurrenceSettingsRoute() {
  const { t } = useTranslation();
  const { projectId } = Route.useParams();
  return (
    <>
      <PageTitle title={t("settings:recurrences.title")} />
      <SettingsPage
        title={t("settings:recurrences.title")}
        description={t("settings:recurrences.subtitle")}
      >
        <RecurrenceSettings key={projectId} projectId={projectId} />
      </SettingsPage>
    </>
  );
}
