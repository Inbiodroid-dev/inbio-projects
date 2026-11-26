import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import type { CustomFieldDefinition } from "@/components/project/custom-field-editor";
import { HttpError } from "@/lib/http-error";
import EditCustomFieldDialog from "./edit-custom-field-dialog";

const updateField = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

// Partial: the dialog primitive pulls in the real i18n setup, which needs the rest.
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/mutations/custom-field/use-update-custom-field", () => ({
  default: () => ({ mutateAsync: updateField, isPending: false }),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

const UPDATED_AT = "2026-11-26T18:00:00.000Z";

const rigor: CustomFieldDefinition = {
  id: "field-1",
  projectId: "project-1",
  name: "Rigor",
  type: "dropdown",
  required: false,
  defaultValue: null,
  options: ["light", "full"],
  position: 1,
  createdAt: UPDATED_AT,
  updatedAt: UPDATED_AT,
};

const notes: CustomFieldDefinition = {
  ...rigor,
  id: "field-2",
  name: "Notes",
  type: "text",
  options: null,
};

const onOpenChange = vi.fn();

function renderDialog(field: CustomFieldDefinition) {
  return render(
    <EditCustomFieldDialog field={field} open onOpenChange={onOpenChange} />,
  );
}

const saveButton = () =>
  screen.getByRole("button", {
    name: "settings:customFields.save",
  }) as HTMLButtonElement;

const nameInput = () =>
  screen.getByLabelText("settings:customFields.nameLabel") as HTMLInputElement;

function change(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

describe("EditCustomFieldDialog", () => {
  afterEach(cleanup);

  beforeEach(() => {
    updateField.mockReset();
    updateField.mockResolvedValue({});
    toastSuccess.mockReset();
    toastError.mockReset();
    onOpenChange.mockReset();
  });

  it("starts from the saved field with nothing to save", () => {
    renderDialog(rigor);

    expect(nameInput().value).toBe("Rigor");
    expect(
      screen
        .getAllByLabelText("settings:customFields.optionAria")
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(["light", "full"]);
    expect(saveButton().disabled).toBe(true);
  });

  it("renames the field and an option, and tells the server which option it was", async () => {
    renderDialog(rigor);

    change(nameInput(), "Nivel de rigor");
    change(
      screen.getAllByLabelText(
        "settings:customFields.optionAria",
      )[0] as HTMLElement,
      "ligero",
    );

    expect(saveButton().disabled).toBe(false);
    expect(screen.getByText("settings:customFields.renamedFrom")).toBeTruthy();

    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(updateField).toHaveBeenCalledWith({
        id: "field-1",
        body: {
          name: "Nivel de rigor",
          options: [
            { originalValue: "light", value: "ligero" },
            { originalValue: "full", value: "full" },
          ],
          updatedAt: UPDATED_AT,
        },
      }),
    );
    expect(toastSuccess).toHaveBeenCalledWith(
      "settings:customFields.editSuccess",
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("adds an option without an original value", async () => {
    renderDialog(rigor);

    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addOption" }),
    );
    const inputs = screen.getAllByLabelText("settings:customFields.optionAria");
    expect(inputs).toHaveLength(3);
    change(inputs[2] as HTMLElement, "estándar");
    fireEvent.click(saveButton());

    await waitFor(() => expect(updateField).toHaveBeenCalled());
    expect(updateField.mock.calls[0]?.[0].body.options).toEqual([
      { originalValue: "light", value: "light" },
      { originalValue: "full", value: "full" },
      { value: "estándar" },
    ]);
  });

  it("removes an option", async () => {
    renderDialog(rigor);

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "settings:customFields.removeOption",
      })[1] as HTMLElement,
    );
    fireEvent.click(saveButton());

    await waitFor(() => expect(updateField).toHaveBeenCalled());
    expect(updateField.mock.calls[0]?.[0].body.options).toEqual([
      { originalValue: "light", value: "light" },
    ]);
  });

  it("does not send an invalid edit and explains why", () => {
    renderDialog(rigor);

    change(nameInput(), "   ");
    fireEvent.click(saveButton());

    expect(updateField).not.toHaveBeenCalled();
    expect(
      screen.getByText("settings:customFields.errorNameRequired"),
    ).toBeTruthy();
  });

  it("rejects duplicate options", () => {
    renderDialog(rigor);

    change(
      screen.getAllByLabelText(
        "settings:customFields.optionAria",
      )[1] as HTMLElement,
      "light",
    );
    fireEvent.click(saveButton());

    expect(updateField).not.toHaveBeenCalled();
    expect(
      screen.getByText("settings:customFields.errorOptionDuplicate"),
    ).toBeTruthy();
  });

  it("only offers a name for a field without options", async () => {
    renderDialog(notes);

    expect(screen.queryByText("settings:customFields.optionsLabel")).toBeNull();
    change(nameInput(), "Remarks");
    fireEvent.click(saveButton());

    await waitFor(() =>
      expect(updateField).toHaveBeenCalledWith({
        id: "field-2",
        body: { name: "Remarks", updatedAt: UPDATED_AT },
      }),
    );
  });

  it.each([
    [409, "settings:customFields.editConflict"],
    [400, "settings:customFields.editOptionInUse"],
    [500, "settings:customFields.editError"],
  ])("reports a %i failure and keeps the dialog open", async (status, key) => {
    updateField.mockRejectedValue(new HttpError(status, "nope"));
    renderDialog(rigor);

    change(nameInput(), "Renamed");
    fireEvent.click(saveButton());

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(key));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(nameInput().value).toBe("Renamed");
  });
});
