import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import PageTitle from "@/components/page-title";
import CustomFieldEditor from "@/components/project/custom-field-editor";
import { SettingsPage } from "@/components/settings/settings-page";

export const Route = createFileRoute(
  "/_layout/_authenticated/dashboard/settings/projects/$projectId/fields",
)({
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useTranslation();
  const { projectId } = Route.useParams();

  return (
    <>
      <PageTitle title={t("settings:projectFields.pageTitle")} />
      <SettingsPage
        title={t("settings:projectFields.title")}
        description={t("settings:projectFields.subtitle")}
      >
        <CustomFieldEditor projectId={projectId} />
      </SettingsPage>
    </>
  );
}
