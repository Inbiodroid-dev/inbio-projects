import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ProjectLeadSelect } from "@/components/project/project-lead-select";
import icons from "@/constants/project-icons";
import useCreateProject from "@/hooks/mutations/project/use-create-project";
import useActiveWorkspace from "@/hooks/queries/workspace/use-active-workspace";
import { useGetActiveWorkspaceUsers } from "@/hooks/queries/workspace-users/use-get-active-workspace-users";
import { useWorkspacePermission } from "@/hooks/use-workspace-permission";
import { cn } from "@/lib/cn";
import generateProjectSlug from "@/lib/generate-project-id";
import { toast } from "@/lib/toast";
import CreateProjectFieldsStep from "./create-project-fields-step";
import CreateProjectLabelsStep from "./create-project-labels-step";
import CreateProjectTasksStep from "./create-project-tasks-step";
import CreateTaskModal from "./create-task-modal";

type CreateProjectModalProps = {
  open: boolean;
  onClose: () => void;
};

function CreateProjectModal({ open, onClose }: CreateProjectModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [selectedIcon, setSelectedIcon] = useState("Layout");
  const [iconPopoverOpen, setIconPopoverOpen] = useState(false);
  const [iconSearch, setIconSearch] = useState("");
  // Set once the project exists, which moves the dialog on to customizing it:
  // first its custom fields, then its labels. Both can be skipped.
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
  const [setupStep, setSetupStep] = useState<"fields" | "labels" | "tasks">(
    "fields",
  );
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const creatingRef = useRef(false);
  const [creating, setCreating] = useState(false);
  const queryClient = useQueryClient();
  const { data: workspace } = useActiveWorkspace();
  const { data: workspaceUsers } = useGetActiveWorkspaceUsers(
    workspace?.id ?? "",
  );
  // The lead is required and must be chosen explicitly: it is not inferred from
  // who is creating the project.
  const [leadId, setLeadId] = useState("");
  const leadOptions = useMemo(
    () =>
      (workspaceUsers?.members ?? []).map((member) => ({
        id: member.userId,
        name: member.user?.name ?? "",
        image: member.user?.image ?? null,
      })),
    [workspaceUsers?.members],
  );
  const { mutateAsync } = useCreateProject({
    name,
    slug,
    workspaceId: workspace?.id ?? "",
    icon: selectedIcon,
    leadId,
  });
  const SelectedIcon =
    icons[selectedIcon as keyof typeof icons] || icons.Layout;
  const filteredIcons = Object.entries(icons).filter(([iconName]) =>
    iconName.toLowerCase().includes(iconSearch.trim().toLowerCase()),
  );
  const navigate = useNavigate();
  const { canUpdateProjects, canCreateTasks, isCheckingPermissions } =
    useWorkspacePermission();

  const goToBoard = (projectId: string) =>
    navigate({
      to: "/dashboard/workspace/$workspaceId/project/$projectId/board",
      params: { workspaceId: workspace?.id ?? "", projectId },
    });

  const handleClose = () => {
    // The project already exists, so leaving the setup step still opens it.
    if (createdProjectId) goToBoard(createdProjectId);
    setTaskModalOpen(false);
    setCreatedProjectId(null);
    setSetupStep("fields");
    setName("");
    setSlug("");
    setSelectedIcon("Layout");
    setLeadId("");
    setIconPopoverOpen(false);
    setIconSearch("");
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !name.trim() ||
      !leadId ||
      isCheckingPermissions ||
      creatingRef.current ||
      createdProjectId
    )
      return;
    creatingRef.current = true;
    setCreating(true);
    try {
      const { id } = await mutateAsync();
      toast.success("Project created successfully");
      if (canUpdateProjects() || canCreateTasks()) {
        setCreatedProjectId(id);
        setSetupStep(canUpdateProjects() ? "fields" : "tasks");
      } else {
        goToBoard(id);
        handleClose();
      }
      // The project is already durable; a refresh failure must not resubmit it.
      void queryClient
        .invalidateQueries({ queryKey: ["projects"] })
        .catch(() => {
          toast.error(t("common:modals.createProject.refreshError"));
        });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("common:modals.createProject.errorToast"),
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    setName(newName);
    setSlug(generateProjectSlug(newName));
  };

  return (
    <>
      <Dialog
        open={open && !taskModalOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !taskModalOpen && !creatingRef.current)
            handleClose();
        }}
      >
        <DialogContent
          className={cn(createdProjectId ? "max-w-xl" : "max-w-md")}
          showCloseButton={false}
        >
          {createdProjectId ? (
            setupStep === "fields" ? (
              <CreateProjectFieldsStep
                projectId={createdProjectId}
                onDone={() => setSetupStep("labels")}
              />
            ) : setupStep === "labels" ? (
              <CreateProjectLabelsStep
                projectId={createdProjectId}
                onDone={() =>
                  canCreateTasks() ? setSetupStep("tasks") : handleClose()
                }
              />
            ) : (
              <CreateProjectTasksStep
                onStart={() => setTaskModalOpen(true)}
                onSkip={handleClose}
              />
            )
          ) : (
            <>
              <DialogHeader className="px-3 pt-4 pb-1 gap-1.5">
                <DialogTitle className="sr-only">
                  {t("common:modals.createProject.title")}
                </DialogTitle>
                <Breadcrumb>
                  <BreadcrumbList className="gap-1 text-xs">
                    <BreadcrumbItem className="text-muted-foreground font-medium tracking-wide">
                      {workspace?.name?.toUpperCase() ||
                        t("common:modals.createProject.workspaceFallback")}
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="[&>svg]:size-3.5" />
                    <BreadcrumbItem className="text-foreground font-medium">
                      {t("common:modals.createProject.breadcrumbNew")}
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
                <DialogDescription className="sr-only">
                  {t("common:modals.createProject.description")}
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-6 px-3 pt-2">
                  <Popover
                    open={iconPopoverOpen}
                    onOpenChange={(open) => {
                      setIconPopoverOpen(open);
                      if (!open) setIconSearch("");
                    }}
                    modal={true}
                  >
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        className="h-8 w-8 p-0"
                        title={t("common:modals.createProject.pickIcon")}
                      >
                        <SelectedIcon className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-2" align="start">
                      <div className="space-y-2">
                        <Input
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          placeholder={t(
                            "common:modals.createProject.searchIcons",
                          )}
                          className="h-8 text-xs"
                        />
                        <div className="max-h-[280px] overflow-y-auto pr-1">
                          <div className="grid grid-cols-6 gap-1.5">
                            {filteredIcons.map(([iconName, Icon]) => {
                              const isSelected = selectedIcon === iconName;
                              return (
                                <Button
                                  key={iconName}
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedIcon(iconName);
                                    setIconPopoverOpen(false);
                                    setIconSearch("");
                                  }}
                                  className={cn(
                                    "h-10 items-center justify-center rounded-md p-0",
                                    isSelected &&
                                      "bg-sidebar-accent text-sidebar-accent-foreground",
                                  )}
                                  title={iconName}
                                >
                                  <Icon className="h-4 w-4" />
                                </Button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Input
                    unstyled
                    value={name}
                    onChange={handleNameChange}
                    autoFocus
                    placeholder={t("common:modals.createProject.projectName")}
                    className="w-full [&_[data-slot=input]]:h-auto [&_[data-slot=input]]:px-0 [&_[data-slot=input]]:py-2 [&_[data-slot=input]]:text-2xl [&_[data-slot=input]]:leading-tight [&_[data-slot=input]]:font-semibold [&_[data-slot=input]]:tracking-tight [&_[data-slot=input]]:text-foreground [&_[data-slot=input]]:placeholder:text-muted-foreground [&_[data-slot=input]]:outline-none"
                    required
                  />
                </div>

                <div className="space-y-3 px-3">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/50 border border-border">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-muted-foreground">
                        {t("common:modals.createProject.keyLabel")}
                      </span>
                      <Input
                        id="project-key"
                        value={slug}
                        onChange={(e) => setSlug(e.target.value)}
                        placeholder="PRO"
                        maxLength={8}
                        className="w-20 h-8 text-center font-semibold text-sm bg-background border-border rounded-lg transition-colors duration-150"
                        required
                      />
                    </div>
                    <div className="flex-1 text-xs text-muted-foreground opacity-80">
                      {t("common:modals.createProject.keyHint", {
                        example: slug || "ABC",
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-muted/50 border border-border">
                    <span className="text-sm font-medium text-muted-foreground">
                      {t("common:modals.createProject.leadLabel")}
                    </span>
                    <ProjectLeadSelect
                      options={leadOptions}
                      value={leadId}
                      onChange={setLeadId}
                      placeholder={t(
                        "common:modals.createProject.leadPlaceholder",
                      )}
                      className="h-8 w-56 text-sm"
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    onClick={handleClose}
                    disabled={creating}
                    variant="outline"
                    size="sm"
                    className="border-border text-foreground hover:bg-accent"
                  >
                    {t("common:actions.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      !name.trim() || !slug.trim() || !leadId || creating
                    }
                    size="sm"
                    className="bg-primary hover:bg-primary/90  disabled:opacity-50"
                  >
                    {t("common:modals.createProject.createButton")}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
      {open && createdProjectId && taskModalOpen && (
        <CreateTaskModal
          open
          projectId={createdProjectId}
          onClose={handleClose}
        />
      )}
    </>
  );
}

export default CreateProjectModal;
