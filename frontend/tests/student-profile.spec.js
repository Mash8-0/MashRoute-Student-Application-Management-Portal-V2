import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
const api = process.env.PLAYWRIGHT_API_URL || "http://127.0.0.1:3001/api/v1";
const pdf = {
  name: "synthetic-passport.pdf",
  mimeType: "application/pdf",
  buffer: fs.readFileSync(
    path.resolve("../backend/tests/fixtures/profile-passport.pdf"),
  ),
};
const png = {
  name: "synthetic-photo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=",
    "base64",
  ),
};
async function step(page, index) {
  await page
    .getByRole("navigation", { name: "Profile steps" })
    .getByRole("button")
    .nth(index)
    .click();
}
async function choose(page, scope, label, search, option) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await scope
    .getByRole("textbox", { name: `Search ${label}`, exact: true })
    .fill(search);
  await scope.getByRole("option", { name: option, exact: true }).click();
}
async function save(page) {
  await page.getByRole("button", { name: "Save Draft", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Saved$/ }),
  ).toBeVisible();
}
async function upload(page, label, file) {
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/documents/upload") && r.request().method() === "POST",
  );
  await page.getByLabel(label, { exact: true }).setInputFiles(file);
  expect((await response).status()).toBe(201);
  await expect(
    page.getByRole("button", { name: "Save Draft", exact: true }),
  ).toBeEnabled();
}
test("six-step draft, linked addresses, qualifications, conditional evidence and completion persist", async ({
  page,
  request,
}, testInfo) => {
  const response = await request.post(api + "/auth/login", {
    data: {
      email: "admin@mashroute.example",
      password: "MashRoutePreview!2026",
    },
  });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  await page.addInitScript(
    (value) =>
      localStorage.setItem(
        "mashroute-auth",
        JSON.stringify({
          state: {
            user: value.user,
            accessToken: value.accessToken,
            isAuthenticated: true,
          },
          version: 0,
        }),
      ),
    auth,
  );
  const failures = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto("/students/new");
  await expect(
    page.getByRole("heading", { name: "Create Student" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Profile steps" }).getByRole("button"),
  ).toHaveCount(6);
  await expect(page.getByText(/Study and Funding/i)).toHaveCount(0);
  const name = `Six Step ${testInfo.project.name} ${Date.now()}`;
  await page.getByLabel("Full Name", { exact: true }).fill(name);
  await page
    .getByLabel("Relation with the Company", { exact: true })
    .selectOption("PARTNER");
  await page
    .getByLabel("Email", { exact: true })
    .fill("student@example.invalid");
  await page.getByLabel("Phone Number", { exact: true }).fill("+60123456789");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/students\/[^/]+\/edit/);
  const id = page.url().match(/students\/([^/]+)\/edit/)[1];
  await page.getByLabel("Given Name", { exact: true }).fill("Single Name");
  await page.getByLabel("Date of Birth", { exact: true }).fill("2099-01-01");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "cannot be in the future",
  );
  await expect(page.getByLabel("Date of Birth", { exact: true })).toHaveValue(
    "2099-01-01",
  );
  await page.getByLabel("Date of Birth", { exact: true }).fill("2001-03-01");
  await choose(
    page,
    page,
    "Nationality",
    "Bangladesh",
    "Bangladeshi (Bangladesh)",
  );
  await choose(page, page, "Passport Issuing Country", "Malaysia", "Malaysia");
  await page
    .getByLabel("Passport Issuing Date", { exact: true })
    .fill("2020-01-01");
  await page
    .getByLabel("Passport Expiry Date", { exact: true })
    .fill("2030-01-01");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Student’s Email", { exact: true })).toHaveValue(
    "student@example.invalid",
  );
  await page
    .getByLabel("Student’s Email", { exact: true })
    .fill("canonical@example.invalid");
  await page
    .getByLabel("Student’s WhatsApp Number", { exact: true })
    .fill("+60198765432");
  const current = page.getByRole("group", {
    name: "Student Current Address",
    exact: true,
  });
  await choose(page, current, "Country", "Malaysia", "Malaysia");
  await expect(
    current.getByRole("combobox", { name: "State", exact: true }),
  ).toBeVisible();
  await current
    .getByLabel("Enter administrative area manually if it is missing")
    .check();
  await current.getByLabel("State (manual entry)").fill("Unmapped region");
  await current.getByLabel("City (manual entry)").fill("Unmapped city");
  await current.getByLabel("Detailed Address").fill("12 Synthetic Lane");
  await page
    .getByRole("group", { name: "Student Permanent Address", exact: true })
    .getByRole("checkbox")
    .check();
  await page
    .getByRole("group", {
      name: "Guardian/Sponsor Current Address",
      exact: true,
    })
    .getByRole("checkbox")
    .check();
  await page
    .getByRole("group", {
      name: "Guardian/Sponsor Permanent Address",
      exact: true,
    })
    .getByRole("checkbox")
    .check();
  await current.getByLabel("Detailed Address").fill("14 Synthetic Lane");
  await expect(
    page.getByRole("group", {
      name: "Guardian/Sponsor Permanent Address",
      exact: true,
    }),
  ).toContainText("14 Synthetic Lane");
  await page
    .getByRole("group", { name: "Student Permanent Address", exact: true })
    .getByRole("checkbox")
    .first()
    .uncheck();
  await page
    .getByRole("group", { name: "Student Permanent Address", exact: true })
    .getByLabel("Detailed Address")
    .fill("Independent address");
  await page
    .getByLabel("Guardian’s / Sponsor’s Email", { exact: true })
    .fill("guardian@example.invalid");
  await save(page);
  await step(page, 0);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    "canonical@example.invalid",
  );
  await expect(page.getByLabel("Full Name", { exact: true })).toHaveValue(name);
  await expect(
    page.getByLabel("Relation with the Company", { exact: true }),
  ).toHaveValue("PARTNER");
  await step(page, 2);
  await save(page);
  await page.reload();
  await expect(
    page.getByRole("group", {
      name: "Guardian/Sponsor Permanent Address",
      exact: true,
    }),
  ).toContainText("14 Synthetic Lane");
  await expect(
    page
      .getByRole("group", { name: "Student Permanent Address", exact: true })
      .getByLabel("Detailed Address"),
  ).toHaveValue("Independent address");
  await page.screenshot({
    path: path.resolve(
      `../docs/qa/student-profile/${testInfo.project.name}-contacts.png`,
    ),
    fullPage: true,
    animations: "disabled",
  });
  await step(page, 3);
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await page
    .getByLabel("Study Level", { exact: true })
    .selectOption("BACHELOR");
  await page
    .getByLabel("Institution Name", { exact: true })
    .fill("Synthetic University");
  await choose(page, page, "Institution’s Country", "Malaysia", "Malaysia");
  await page.getByLabel("Grade / GPA / CGPA", { exact: true }).fill("4.5");
  await page.getByLabel("Grade Out Of", { exact: true }).selectOption("CGPA_4");
  await page.getByLabel("Completion Year", { exact: true }).fill("2020");
  await save(page);
  await page.reload();
  await expect(
    page.getByLabel("Institution Name", { exact: true }),
  ).toHaveValue("Synthetic University");
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await expect(
    page.getByText("Grade must be a number within the selected scale"),
  ).toBeVisible();
  await page.getByLabel("Grade / GPA / CGPA", { exact: true }).fill("3.875");
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Add Another Record" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add Another Record" }).click();
  await page.getByLabel("Study Level", { exact: true }).selectOption("A_LEVEL");
  await page
    .getByLabel("Institution Name", { exact: true })
    .fill("Synthetic School");
  await page.getByLabel("Grade / GPA / CGPA", { exact: true }).fill("A* A B");
  await page.getByLabel("Completion Year", { exact: true }).fill("2016");
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await save(page);
  await step(page, 4);
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await expect(page.getByLabel("Result Status", { exact: true })).toHaveValue(
    "PENDING",
  );
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await expect(page.getByRole("article")).toContainText("Pending Result");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByLabel("Upload IELTS Result", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("heading", { name: "IELTS Result", exact: true })
      .locator(".."),
  ).toContainText("Optional");
  await step(page, 4);
  await page.getByRole("button", { name: "Add Another Record" }).click();
  await page.getByLabel("Test Type", { exact: true }).selectOption("MOI");
  await expect(page.getByLabel("Test Mode", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Overall Score", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Selected for profile" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByLabel("Upload MOI Document", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Upload IELTS Result", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Complete Profile", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Complete the listed requirements",
  );
  await upload(page, "Upload Passport Information Page", pdf);
  await upload(page, "Upload Full Scanned Copy of Passport", pdf);
  await upload(page, "Upload Student’s Passport Photo", png);
  const photoCard = page
    .getByRole("article")
    .filter({ hasText: "synthetic-photo.png" });
  await photoCard.getByRole("button", { name: "Preview", exact: true }).click();
  const previewDialog = page.getByRole("dialog", {
    name: "synthetic-photo.png",
    exact: true,
  });
  await expect(previewDialog.locator("iframe")).toHaveAttribute(
    "src",
    /^blob:/,
  );
  await page.keyboard.press("Escape");
  await expect(previewDialog).not.toBeVisible();

  await page
    .getByLabel("Link new academic files to", { exact: true })
    .selectOption({ label: "Bachelor’s Degree · Synthetic University" });
  await upload(page, "Upload Academic Documents", pdf);
  await upload(page, "Upload MOI Document", pdf);
  await page
    .getByRole("button", { name: "Add Other Relevant Document" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Add Other Relevant Document",
  });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel("Document Type", { exact: true })
    .selectOption("HEALTH_DECLARATION");
  await dialog.getByLabel("File upload", { exact: false }).setInputFiles(pdf);
  await dialog
    .getByLabel("Document title (optional)")
    .fill("Synthetic Health Declaration");
  await dialog.getByRole("button", { name: "Save Document" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page
      .getByRole("article")
      .filter({ hasText: "Synthetic Health Declaration" }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Add Other Relevant Document" })
    .click();
  await dialog
    .getByLabel("Document Type", { exact: true })
    .selectOption("UNIVERSITY_APPLICATION_FORM");
  await dialog.getByLabel("File upload", { exact: false }).setInputFiles(pdf);
  await dialog
    .getByLabel("Document title (optional)")
    .fill("Synthetic University Form");
  await dialog.getByRole("button", { name: "Save Document" }).click();
  await expect(dialog).not.toBeVisible();
  const universityFile = page
    .getByRole("article")
    .filter({ hasText: "Synthetic University Form" });
  const chooser = page.waitForEvent("filechooser");
  await universityFile
    .getByRole("button", { name: "Replace", exact: true })
    .click();
  await (await chooser).setFiles({ ...pdf, name: "replacement-form.pdf" });
  await expect(universityFile).toContainText("Version 2");
  const download = page.waitForEvent("download", { timeout: 10000 });
  await universityFile
    .getByRole("button", { name: "Download", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe("replacement-form.pdf");
  await universityFile
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(universityFile).toHaveCount(0);
  await page
    .getByRole("button", { name: "Add Other Relevant Document" })
    .click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Complete Profile", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: /^Profile complete$/ }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Final Profile Review" }),
  ).toBeVisible();
  await expect(
    page.getByText("All profile completion requirements are met", {
      exact: false,
    }),
  ).toBeVisible();
  await page.screenshot({
    path: path.resolve(
      `../docs/qa/student-profile/${testInfo.project.name}-documents.png`,
    ),
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("heading", { name: "Final Profile Review" })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.resolve(
      `../docs/qa/student-profile/${testInfo.project.name}-review.png`,
    ),
    animations: "disabled",
  });
  await step(page, 4);
  await page.getByRole("button", { name: "Add Another Record" }).click();
  await page.getByLabel("Test Type", { exact: true }).selectOption("NONE");
  await expect(page.getByLabel("Result Status", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Add Record", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByLabel("Upload MOI Document", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByLabel("Upload IELTS Result", { exact: true }),
  ).toHaveCount(0);
  const final = await request.get(api + `/students/${id}/profile-review`, {
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });
  const data = (await final.json()).data;
  expect(data.student.email).toBe("canonical@example.invalid");
  expect(data.student.givenName).toBe("Single Name");
  expect(data.qualifications).toHaveLength(2);
  expect(data.englishAttempts).toHaveLength(3);
  expect(
    data.documents.filter((d) => d.type === "MOI_CERTIFICATE"),
  ).toHaveLength(1);
  expect(data.completion.isComplete).toBeTruthy();
  expect(failures).toEqual([]);
  fs.writeFileSync(
    path.resolve(
      `../docs/qa/student-profile/${testInfo.project.name}-preview.json`,
    ),
    JSON.stringify(
      {
        studentId: id,
        url: new URL(`/students/${id}/edit`, testInfo.project.use.baseURL).href,
        synthetic: true,
      },
      null,
      2,
    ),
  );
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(
      page.getByRole("dialog", { name: "Main navigation" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Main navigation" }),
    ).not.toBeVisible();
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBeFalsy();
});
