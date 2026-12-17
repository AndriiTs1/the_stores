import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  execute: vi.fn(),
  db: { marker: "db" },
}));

vi.mock("server-only", () => ({}));
vi.mock("./authorization", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("./db", () => ({ db: mocks.db }));
vi.mock("./audit-log-core", () => ({ executeAuditedStoreOperation: mocks.execute }));

import { auditedStoreOperation } from "./audit-log";

const request = {
  action: "STORE_STATUS_CHANGE" as const,
  storeId: "store_1",
  to: "READY" as const,
  operation: async () => "done",
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("auditedStoreOperation", () => {
  it("records nothing and refuses without a session", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.getCurrentUser.mockResolvedValue(null);

    await expect(auditedStoreOperation(request)).rejects.toThrow("UNAUTHORIZED");

    expect(mocks.execute).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("[audit] AUDIT_UNAUTHENTICATED", { action: "STORE_STATUS_CHANGE" });
    warn.mockRestore();
  });

  it("acts as the signed-in user of the request, never as one the caller names", async () => {
    mocks.getCurrentUser.mockResolvedValue({ id: "user_session", email: "a@b.ch" });
    mocks.execute.mockResolvedValue("done");

    await expect(auditedStoreOperation({ ...request, userId: "user_forged" } as never)).resolves.toBe("done");

    expect(mocks.execute).toHaveBeenCalledWith(mocks.db, "user_session", expect.objectContaining({
      action: "STORE_STATUS_CHANGE",
      storeId: "store_1",
    }));
  });
});

/** Every non-test source file under src, without the generated Prisma client. */
function sourceFiles(directory = join(process.cwd(), "src")): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) return entry.name === "generated" ? [] : sourceFiles(path);

    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("AuditLog append-only in the application", () => {
  const files = sourceFiles().map((path) => ({
    path: relative(process.cwd(), path),
    text: readFileSync(path, "utf8"),
  }));

  it("finds the source files", () => {
    expect(files.map((file) => file.path)).toContain("src/lib/audit-log-core.ts");
  });

  it("never updates, deletes or upserts audit events", () => {
    const mutation = /auditLog\s*\.\s*(update|updateMany|updateManyAndReturn|delete|deleteMany|upsert)\b/;
    const rawMutation = /(UPDATE|DELETE\s+FROM|TRUNCATE)\s+(TABLE\s+)?"AuditLog"/i;

    expect(files.filter((file) => mutation.test(file.text) || rawMutation.test(file.text)))
      .toEqual([]);
  });

  it("writes audit events only in the audit service", () => {
    const writers = files.filter((file) => /auditLog\s*\.\s*(create|createMany)/.test(file.text));

    expect(writers.map((file) => file.path)).toEqual(["src/lib/audit-log-core.ts"]);
  });

  it("reaches the audit service core only through audit-log.ts", () => {
    const importers = files.filter((file) => /from\s+["'][^"']*audit-log-core["']/.test(file.text));

    expect(importers.map((file) => file.path)).toEqual(["src/lib/audit-log.ts"]);
  });

  it("keeps the database test fixture out of the application", () => {
    const importers = files.filter((file) => /audit-log-test-fixture/.test(file.text));

    expect(importers).toEqual([]);
  });

  it("does not use the legacy Basic Auth for audited operations", () => {
    const audit = files.filter((file) => /src\/lib\/audit-log[^/]*\.ts$/.test(file.path));

    expect(audit.map((file) => file.path).sort()).toEqual([
      "src/lib/audit-log-core.ts",
      "src/lib/audit-log-policy.ts",
      "src/lib/audit-log-test-fixture.ts",
      "src/lib/audit-log.ts",
    ]);

    for (const file of audit) {
      expect(file.text).not.toMatch(/admin-auth|isAdminAuthorized/);
    }
  });
});
