import { createInstance } from "i18next";
import { describe, expect, it } from "vite-plus/test";

import en from "../../../../../../i18n/en-US.json";
import es from "../../../../../../i18n/es-ES.json";

describe("creation terminology", () => {
  it.each([
    [
      "en",
      en,
      "subtask",
      "subtasks",
      "Subtask title",
      "Add a description for the subtask...",
    ],
    [
      "es",
      es,
      "subtarea",
      "subtareas",
      "Título de la subtarea",
      "Añade una descripción para la subtarea...",
    ],
  ])(
    "translates subtask copy and plural forms in %s",
    async (language, resource, singular, plural, title, description) => {
      const i18n = createInstance();
      await i18n.init({
        lng: language,
        resources: { [language]: { common: resource.common } },
        defaultNS: "common",
        interpolation: { escapeValue: false },
      });
      expect(i18n.t("subtaskBatch.titlePlaceholder")).toBe(title);
      expect(i18n.t("subtaskBatch.descriptionPlaceholder")).toBe(description);
      for (const key of [
        "count",
        "created",
        "discardTitle",
        "discardDescription",
        "discardButton",
        "uncertainClose",
      ]) {
        expect(
          i18n.t(`subtaskBatch.${key}`, { count: 1 }).toLowerCase(),
        ).toContain(singular);
        expect(
          i18n.t(`subtaskBatch.${key}`, { count: 2 }).toLowerCase(),
        ).toContain(plural);
      }
      for (const key of [
        "untitled",
        "attachmentDuplicate",
        "required",
        "row",
        "prepareError",
        "success",
        "createError",
        "assignHint",
        "duplicate",
        "remove",
      ]) {
        expect(
          i18n.t(`subtaskBatch.${key}`, { number: 1 }).toLowerCase(),
        ).toContain(singular);
      }
    },
  );

  it.each([
    ["en", en, "parent task", "parent tasks"],
    ["es", es, "tarea padre", "tareas padre"],
  ])(
    "translates parent task copy in %s",
    async (language, resource, singular, plural) => {
      const i18n = createInstance();
      await i18n.init({
        lng: language,
        resources: { [language]: { common: resource.common } },
        defaultNS: "common",
      });
      expect(
        i18n.t("parentTaskBatch.titlePlaceholder").toLowerCase(),
      ).toContain(singular);
      expect(i18n.t("parentTaskBatch.count", { count: 1 })).toContain(singular);
      expect(i18n.t("parentTaskBatch.count", { count: 2 })).toContain(plural);
      expect(i18n.t("parentTaskBatch.createMany", { count: 2 })).toContain(
        plural,
      );
    },
  );
});
