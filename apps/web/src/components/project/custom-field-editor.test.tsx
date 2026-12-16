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
import CustomFieldEditor from "./custom-field-editor";

const create = vi.fn();
vi.mock("react-i18next", async (original) => ({
  ...(await original<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock(
  "@/hooks/queries/custom-field/use-get-custom-fields-by-project",
  () => ({ default: () => ({ data: [], isLoading: false }) }),
);
vi.mock("@/hooks/mutations/custom-field/use-create-custom-field", () => ({
  default: () => ({ mutateAsync: create, isPending: false }),
}));
vi.mock("@/hooks/mutations/custom-field/use-delete-custom-field", () => ({
  default: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/mutations/custom-field/use-reorder-custom-field", () => ({
  useReorderCustomFields: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock(
  "@/components/project/edit-custom-field/edit-custom-field-dialog",
  () => ({ default: () => null }),
);
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(cleanup);
beforeEach(() => {
  create.mockReset();
  create.mockResolvedValue({});
});

async function chooseType(type: string) {
  fireEvent.click(screen.getByTitle("settings:customFields.typePlaceholder"));
  fireEvent.click(
    await screen.findByText(`settings:customFields.types.${type}`),
  );
}
function setName(value = "Mes planeado") {
  fireEvent.change(
    screen.getByPlaceholderText("settings:customFields.namePlaceholder"),
    { target: { value } },
  );
}
function addOption(value: string) {
  fireEvent.click(
    screen.getByRole("button", { name: "settings:customFields.addOption" }),
  );
  const inputs = screen.getAllByLabelText("settings:customFields.optionAria");
  fireEvent.change(inputs[inputs.length - 1], { target: { value } });
}

describe("CustomFieldEditor creation", () => {
  it("edits and removes separate dropdown options and rejects empty and duplicate options", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    await chooseType("dropdown");
    setName();
    addOption("Marzo");
    addOption("Marzo");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "settings:customFields.errorOptionDuplicate",
    );
    expect(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    ).toBeDisabled();
    const inputs = screen.getAllByLabelText("settings:customFields.optionAria");
    fireEvent.change(inputs[1], { target: { value: "" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "settings:customFields.errorOptionEmpty",
    );
    fireEvent.change(inputs[1], { target: { value: "Abril" } });
    addOption("Eliminar");
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "settings:customFields.removeOption",
      })[2],
    );
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "dropdown",
          options: ["Marzo", "Abril"],
          required: false,
        }),
      ),
    );
  });

  it("saves a required multiselect with selected defaults", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    await chooseType("dropdown");
    setName();
    addOption("Marzo");
    addOption("Abril");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "settings:customFields.multiple" }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", { name: "settings:customFields.required" }),
    );
    const input = screen.getByRole("combobox");
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Marzo" }));
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "multiselect",
          options: ["Marzo", "Abril"],
          required: true,
          defaultValue: '["Marzo"]',
        }),
      ),
    );
  });

  it("saves a single dropdown default", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    await chooseType("dropdown");
    setName();
    addOption("Marzo");
    addOption("Abril");
    const input = screen.getByRole("combobox");
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Marzo" }));
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "dropdown",
          options: ["Marzo", "Abril"],
          defaultValue: "Marzo",
        }),
      ),
    );
  });

  it("saves a text default", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    setName("Notas");
    fireEvent.change(
      screen.getByPlaceholderText(
        "settings:customFields.defaultValuePlaceholder",
      ),
      { target: { value: "Pendiente" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ type: "text", defaultValue: "Pendiente" }),
      ),
    );
  });

  it("saves a date default selected from the calendar", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    await chooseType("date");
    setName("Fecha");
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.pickDate" }),
    );
    const today = new Date();
    fireEvent.click(
      await screen.findByText(String(today.getDate()), { selector: "button" }),
    );
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    const expected = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ type: "date", defaultValue: expected }),
      ),
    );
  });

  it("saves false as a boolean default", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    await chooseType("boolean");
    setName("Confirmado");
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ type: "boolean", defaultValue: "false" }),
      ),
    );
  });

  it("saves a decimal number default", async () => {
    render(<CustomFieldEditor projectId="p1" />);
    await chooseType("number");
    setName("Estimación");
    const input = screen.getByPlaceholderText(
      "settings:customFields.defaultValuePlaceholder",
    );
    expect(input).toHaveAttribute("step", "any");
    fireEvent.change(input, { target: { value: "1.5" } });
    fireEvent.click(
      screen.getByRole("button", { name: "settings:customFields.addButton" }),
    );
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ type: "number", defaultValue: "1.5" }),
      ),
    );
  });
});
