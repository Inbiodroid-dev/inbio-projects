import { createFileRoute, redirect } from "@tanstack/react-router";
import { getPendingInvitations } from "@/fetchers/invitation/get-pending-invitations";
import getWorkspaces from "@/fetchers/workspace/get-workspaces";
import { authClient } from "@/lib/auth-client";
import { handleUnauthorized, isUnauthorizedError } from "@/lib/http-error";

export const Route = createFileRoute("/_layout/_authenticated/dashboard/")({
  beforeLoad: async ({ context }) => {
    try {
      const activeWorkspaceId =
        context.session?.session?.activeOrganizationId;

      if (activeWorkspaceId) {
        throw redirect({
          to: "/dashboard/workspace/$workspaceId",
          params: { workspaceId: activeWorkspaceId },
        });
      }

      const [workspaces, invitations] = await Promise.all([
        getWorkspaces(),
        getPendingInvitations(),
      ]);

      if (invitations && invitations.length > 0 && !workspaces.length) {
        throw redirect({ to: "/invitations" });
      }

      if (workspaces.length > 0) {
        const firstWorkspace = workspaces[0];
        await authClient.organization.setActive({
          organizationId: firstWorkspace.id,
        });

        throw redirect({
          to: "/dashboard/workspace/$workspaceId",
          params: { workspaceId: firstWorkspace.id },
        });
      }

      throw redirect({ to: "/onboarding" });
    } catch (error) {
      if (isUnauthorizedError(error)) {
        handleUnauthorized();
        return;
      }
      throw error;
    }
  },
});
