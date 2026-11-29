import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

const customer = "E2E Holdings Inc";
const iso = (date: Date) => date.toISOString().slice(0, 10);
const daysAgo = (days: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - days); return iso(d); };
const card = (page: Page, number: string) => page.locator(".invoice-record-card", { has: page.getByText(number, { exact: true }) });

async function openInvoices(page: Page) {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: /Invoices/ }).click();
  await expect(page.getByRole("heading", { name: "Invoices", level: 1 })).toBeVisible();
}

async function menuAction(page: Page, number: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${number}` }).last().click();
  await page.locator(".invoice-menu").getByRole("button", { name: action }).click();
}

async function apiInvoice(request: APIRequestContext, body: Record<string, unknown>) {
  const response = await request.post("/api/invoices", { data: { customer, billingEmail: "ap@e2e.test", billingAddress: "1 Test Way", terms: "Net 30", currency: "USD", billingPeriod: "2026-08", lines: [{ description: "Seeded", quantity: 1, rate: 500 }], ...body } });
  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()).number as string;
}

test.beforeAll(async ({ request }) => {
  const response = await request.post("/api/customers", { data: { legalName: customer, contactName: "Ada Payable", email: "ap@e2e.test", address: "1 Test Way", currency: "USD" } });
  expect(response.status(), await response.text()).toBe(201);
});

test("creates an invoice stamped with its billing month", async ({ page }) => {
  await openInvoices(page);
  await page.getByRole("button", { name: "＋ New invoice" }).click();
  await expect(page.getByRole("heading", { name: "Create invoice" })).toBeVisible();
  await expect(page.getByLabel(/^Customer/).and(page.locator("select"))).toHaveValue(customer);
  await page.getByLabel("Billing month").fill("2026-09");
  await page.getByLabel("Description", { exact: true }).fill("Monthly platform fee");
  await page.getByLabel("Rate", { exact: true }).fill("1500");
  await page.getByRole("button", { name: "Generate invoice" }).click();

  await expect(page.getByText("INV-", { exact: false }).first()).toBeVisible();
  await expect(page.locator(".invoice-meta")).toContainText("September 2026");
  await page.locator(".close-preview").click();
  const number = (await page.locator(".invoice-record-card strong").first().textContent())!;
  await expect(card(page, number)).toContainText("For September 2026");
  await expect(card(page, number)).toContainText("$1,500");
});

test("warns when the customer is already billed for that month", async ({ page }) => {
  await openInvoices(page);
  await page.getByRole("button", { name: "＋ New invoice" }).click();
  await page.getByLabel("Billing month").fill("2026-09");
  await expect(page.getByRole("status")).toContainText(`already billed to ${customer} for September 2026`);
  await page.getByLabel("Billing month").fill("2026-10");
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("issues, sends and records a full payment from the invoice menu", async ({ page }) => {
  await openInvoices(page);
  const number = (await page.locator(".invoice-record-card strong").first().textContent())!;
  await menuAction(page, number, "Issue invoice");
  await expect(card(page, number)).toContainText("Issued");
  await menuAction(page, number, "Mark as sent");
  await expect(card(page, number)).toContainText("Sent");

  await menuAction(page, number, "Record payment");
  const dialog = page.getByRole("dialog", { name: "Record payment" });
  await expect(dialog.locator("select").first()).toHaveValue(number);
  await expect(dialog.getByLabel("Amount", { exact: true })).toHaveValue("1500");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(card(page, number)).toContainText("Paid");
});

test("lists past-due invoices under the Overdue tab", async ({ page, request }) => {
  const overdue = await apiInvoice(request, { issueDate: daysAgo(60), dueDate: daysAgo(30) });
  for (const action of ["issue", "mark-sent"]) expect((await request.patch(`/api/invoices/${overdue}`, { data: { action } })).ok()).toBe(true);
  const draft = await apiInvoice(request, { issueDate: daysAgo(60), dueDate: daysAgo(30) }); // drafts never count as overdue

  await openInvoices(page);
  const tabs = page.locator(".invoice-page-tools .tabs");
  await expect(tabs.getByRole("button", { name: /Overdue/ })).toContainText("1");
  await tabs.getByRole("button", { name: /Overdue/ }).click();
  await expect(page.locator(".invoice-record-card")).toHaveCount(1);
  await expect(card(page, overdue)).toContainText("Overdue");
  await expect(card(page, draft)).toHaveCount(0);
});

test("filters invoices by billing month", async ({ page }) => {
  await openInvoices(page);
  await page.getByLabel("Billing month").fill("2026-09");
  await expect(page.locator(".invoice-record-card")).toHaveCount(1);
  await expect(page.locator(".invoice-record-card")).toContainText("For September 2026");
  await page.getByRole("button", { name: "Clear billing month filter" }).click();
  await expect(page.locator(".invoice-record-card")).toHaveCount(3);
});
