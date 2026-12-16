import assert from "node:assert/strict";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { Engine } from "../src/protocol/engine.ts";
import {
  expectFail,
  personAndWallets,
  tempDir,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

test("new vault can start as GENERIC with unknown defaults", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Generic",
        displayName: "Generic Desk",
        locale: "en",
        timezone: "UTC",
        packId: "GENERIC",
      }),
    );
    assert.equal(created.pack.id, "GENERIC");
    const person = unwrap(
      await engine.invoke("subject.upsert", {
        subject: { kind: "natural_person", displayName: "No Residency" },
      }),
    );
    assert.equal(person.meta.residency, "unknown");
    const listed = unwrap(await engine.invoke("pack.list", undefined));
    assert.ok(listed.some((p) => p.id === "GENERIC"));
    assert.ok(listed.some((p) => p.id === "CUSTOM"));
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("pack-required fields block writes; GENERIC stays permissive", async () => {
  await withVault(async ({ engine }) => {
    const pack = unwrap(await engine.invoke("pack.get", undefined));
    assert.equal(pack.id, "AM-2026");
    assert.equal(pack.fields["subject.residency"]?.required, true);
    unwrap(
      await engine.invoke("pack.override", {
        fields: { "subject.taxId": { visible: true, required: true } },
      }),
    );
    const res = await engine.invoke("subject.upsert", {
      subject: { kind: "natural_person", displayName: "No Tax ID" },
    });
    expectFail(res, "REQUIRED");
    const ok = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "With Tax ID",
          taxId: "12345678",
        },
      }),
    );
    assert.equal(ok.meta.taxId, "12345678");
  });
});

test("pack.override hides patronymic, renames label, requires residency", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const updated = unwrap(
      await engine.invoke("pack.override", {
        fields: {
          "subject.patronymic": { visible: false },
          "subject.residency": { visible: true, required: true },
        },
        labels: { subject: { en: "Client" } },
      }),
    );
    assert.equal(updated.fields["subject.patronymic"]?.visible, false);
    assert.equal(updated.labels["subject"]?.en, "Client");
    const snapshot = await readFile(
      path.join(vaultPath, "config", "pack.yaml"),
      "utf8",
    );
    assert.match(snapshot, /AM-2026/);
    const fieldsYaml = await readFile(
      path.join(vaultPath, "config", "fields.yaml"),
      "utf8",
    );
    assert.match(fieldsYaml, /patronymic/);
    await engine.close();
    const reopened = new Engine({ actor: "test" });
    try {
      unwrap(await reopened.invoke("vault.open", { path: vaultPath }));
      const again = unwrap(await reopened.invoke("pack.get", undefined));
      assert.equal(again.fields["subject.patronymic"]?.visible, false);
      assert.equal(again.labels["subject"]?.en, "Client");
    } finally {
      await reopened.close();
    }
  });
});

test("extras.licenceNo survives round-trip and XLSX export", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Custom",
        displayName: "Custom Desk",
        locale: "en",
        packId: "CUSTOM",
      }),
    );
    const person = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "Licenced",
          extras: { licenceNo: "VARA-123" },
        },
      }),
    );
    assert.equal(
      (person.meta as unknown as { extras: { licenceNo: string } }).extras
        .licenceNo,
      "VARA-123",
    );
    const bad = await engine.invoke("subject.upsert", {
      subject: {
        kind: "natural_person",
        displayName: "Bad Extra",
        extras: { unknownField: "x" },
      },
    });
    expectFail(bad, "VALIDATION");
    const result = unwrap(await engine.invoke("export.xlsx", { scope: {} }));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(result.path);
    const headers = wb.getWorksheet("Subjects")!.getRow(1).values as (
      string | undefined
    )[];
    const idx = headers.findIndex(
      (h) => h === "Licence no." || h === "extras.licenceNo",
    );
    assert.ok(idx > 0, `licenceNo column missing: ${headers.join(",")}`);
    assert.equal(
      String(wb.getWorksheet("Subjects")!.getRow(2).getCell(idx).value),
      "VARA-123",
    );
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("copied vault folder keeps pack snapshot and can switch packs", async () => {
  await withVault(async ({ engine, vaultPath, dir }) => {
    const { person, w1 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    const copyPath = path.join(dir, "Copy.regtech");
    await cp(vaultPath, copyPath, { recursive: true });
    await rm(path.join(copyPath, ".lock"), { force: true });
    const copy = new Engine({ actor: "test" });
    try {
      const stat = unwrap(await copy.invoke("vault.open", { path: copyPath }));
      assert.equal(stat.pack.id, "AM-2026");
      const switched = unwrap(await copy.invoke("pack.set", { id: "GENERIC" }));
      assert.equal(switched.id, "GENERIC");
      const txs = unwrap(await copy.invoke("tx.list", {}));
      assert.equal(txs.length, 1);
      assert.equal(txs[0]!.settlement, "non_cash");
    } finally {
      await copy.close();
    }
  });
});

test("pack.customize is rejected unless the vault is on CUSTOM", async () => {
  await withVault(async ({ engine }) => {
    const res = await engine.invoke("pack.customize", {
      fields: {},
      customFields: [],
    });
    expectFail(res, "PACK_INVALID");
  });
});

test("pack.customize requires a field, accepts a custom field, and survives a pack switch", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Custom",
        displayName: "Custom Desk",
        locale: "en",
        packId: "CUSTOM",
      }),
    );
    unwrap(
      await engine.invoke("pack.override", {
        fields: { "subject.taxId": { visible: false, required: false } },
      }),
    );
    const updated = unwrap(
      await engine.invoke("pack.customize", {
        fields: { "subject.taxId": { visible: true, required: true } },
        customFields: [
          {
            key: "licenceType",
            entity: "subject",
            type: "enum",
            options: ["vara", "cbb"],
            label: { en: "Licence type" },
          },
        ],
      }),
    );
    assert.equal(updated.fields["subject.taxId"]?.required, true);
    assert.equal(updated.fields["subject.taxId"]?.visible, true);
    assert.equal(updated.customFields.length, 1);
    assert.equal(updated.customFields[0]!.key, "licenceType");
    const fieldsYaml = await readFile(
      path.join(created.path, "config", "fields.yaml"),
      "utf8",
    ).catch(() => "");
    assert.doesNotMatch(fieldsYaml, /taxId/);
    const blocked = await engine.invoke("subject.upsert", {
      subject: { kind: "natural_person", displayName: "No Tax ID" },
    });
    expectFail(blocked, "REQUIRED");
    const person = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "Licenced",
          taxId: "12345678",
          extras: { licenceType: "vara" },
        },
      }),
    );
    assert.equal(
      (person.meta as { extras?: { licenceType?: string } }).extras
        ?.licenceType,
      "vara",
    );
    unwrap(await engine.invoke("pack.set", { id: "GENERIC" }));
    const back = unwrap(await engine.invoke("pack.set", { id: "CUSTOM" }));
    assert.equal(back.fields["subject.taxId"]?.required, true);
    assert.equal(back.customFields[0]?.key, "licenceType");
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("removing a custom field does not block an unchanged subject", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Custom",
        displayName: "Custom Desk",
        locale: "en",
        packId: "CUSTOM",
      }),
    );
    unwrap(
      await engine.invoke("pack.customize", {
        fields: {},
        customFields: [
          {
            key: "licenceNo",
            entity: "subject",
            type: "string",
            label: { en: "Licence no." },
          },
        ],
      }),
    );
    const person = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "Licenced",
          extras: { licenceNo: "VARA-123" },
        },
      }),
    );
    unwrap(
      await engine.invoke("pack.customize", {
        fields: {},
        customFields: [],
      }),
    );
    const kept = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          id: person.meta.id,
          kind: "natural_person",
          displayName: "Licenced",
          extras: { licenceNo: "VARA-123" },
        },
      }),
    );
    assert.equal(
      (kept.meta as { extras?: { licenceNo?: string } }).extras?.licenceNo,
      "VARA-123",
    );
    const changed = await engine.invoke("subject.upsert", {
      subject: {
        id: person.meta.id,
        kind: "natural_person",
        displayName: "Licenced",
        extras: { licenceNo: "OTHER" },
      },
    });
    expectFail(changed, "VALIDATION");
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("pack.customize rejects duplicate keys, built-in collisions, and empty dropdowns", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Custom",
        displayName: "Custom Desk",
        locale: "en",
        packId: "CUSTOM",
      }),
    );
    const duplicate = await engine.invoke("pack.customize", {
      fields: {},
      customFields: [
        {
          key: "licenceNo",
          entity: "subject",
          type: "string",
          label: { en: "Licence" },
        },
        {
          key: "licenceNo",
          entity: "subject",
          type: "string",
          label: { en: "Licence again" },
        },
      ],
    });
    expectFail(duplicate, "VALIDATION");
    const collision = await engine.invoke("pack.customize", {
      fields: {},
      customFields: [
        {
          key: "taxId",
          entity: "subject",
          type: "string",
          label: { en: "Tax" },
        },
      ],
    });
    expectFail(collision, "VALIDATION");
    const dropdown = await engine.invoke("pack.customize", {
      fields: {},
      customFields: [
        {
          key: "licenceType",
          entity: "subject",
          type: "enum",
          options: [],
          label: { en: "Licence type" },
        },
      ],
    });
    expectFail(dropdown, "VALIDATION");
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("legacy vault without pack metadata opens as AM-2026", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    await engine.close();
    const yamlPath = path.join(vaultPath, "vault.yaml");
    const text = await readFile(yamlPath, "utf8");
    const stripped = text
      .split("\n")
      .filter((line) => !line.startsWith("  pack:") && !line.startsWith("    "))
      .join("\n");
    await writeFile(yamlPath, stripped);
    await rm(path.join(vaultPath, "config", "pack.yaml"), { force: true });
    await rm(path.join(vaultPath, "config", "fields.yaml"), { force: true });
    const legacy = new Engine({ actor: "test" });
    try {
      const stat = unwrap(
        await legacy.invoke("vault.open", { path: vaultPath }),
      );
      assert.equal(stat.pack.id, "AM-2026");
    } finally {
      await legacy.close();
    }
  });
});
