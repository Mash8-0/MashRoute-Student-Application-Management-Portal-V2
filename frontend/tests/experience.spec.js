import { test, expect } from "@playwright/test";

const apiURL = process.env.PLAYWRIGHT_API_URL || "http://127.0.0.1:3001/api/v1";

async function signIn(page, request) {
  const response = await request.post(`${apiURL}/auth/login`, {
    data: {
      email: "admin@mashroute.example",
      password: "MashRoutePreview!2026",
    },
  });
  expect(response.ok()).toBeTruthy();
  const auth = (await response.json()).data;
  await page.addInitScript((value) => {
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
    );
  }, auth);
}

function trackApiRequests(page) {
  const pending = new Set();
  page.on("request", (request) => {
    if (
      ["xhr", "fetch"].includes(request.resourceType()) &&
      new URL(request.url()).pathname.startsWith("/api/")
    )
      pending.add(request);
  });
  page.on("requestfinished", (request) => pending.delete(request));
  page.on("requestfailed", (request) => pending.delete(request));
  return pending;
}

test.beforeEach(async ({ page, request }) => {
  await signIn(page, request);
});

test("slow student requests show a table skeleton and clear when real rows arrive", async ({
  page,
}, testInfo) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/api/v1/students",
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  try {
    await page.goto("/students");
    await expect(
      page.getByRole("status").filter({ hasText: "Loading records" }),
    ).toBeVisible();
    await expect(page.locator("table .ui-skeleton").first()).toBeVisible();
    await expect(
      page.getByRole("status", { name: "Loading page data" }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("table-loading.png"),
      animations: "disabled",
    });
  } finally {
    release();
  }
  await expect(page.locator("table .ui-skeleton")).toHaveCount(0);
  await expect(
    page.getByRole("status", { name: "Loading page data" }),
  ).toHaveCount(0);
  await expect(page.locator("tbody tr").first()).toBeVisible();
});

test("request indicator settles after concurrent success, failure, and cancellation", async ({
  page,
}) => {
  const inFlight = trackApiRequests(page);
  await page.goto("/students");
  await expect(page.locator("table .ui-skeleton")).toHaveCount(0);
  let releaseA, releaseB;
  const gateA = new Promise((resolve) => {
    releaseA = resolve;
  });
  const gateB = new Promise((resolve) => {
    releaseB = resolve;
  });
  await page.route("**/api/v1/__experience/a", async (route) => {
    await gateA;
    await route.fulfill({ json: {} });
  });
  await page.route("**/api/v1/__experience/b", async (route) => {
    await gateB;
    await route.fulfill({
      status: 503,
      json: { message: "Synthetic service failure" },
    });
  });
  await page.evaluate(() =>
    import("/src/api/axios.js").then(({ default: api }) => {
      window.experienceFirst = api.get("/__experience/a");
      window.experienceRequests = Promise.allSettled([
        window.experienceFirst,
        api.get("/__experience/b"),
      ]);
    }),
  );
  try {
    await expect(
      page.getByRole("status", { name: "Loading page data" }),
    ).toBeVisible();
    releaseA();
    await page.evaluate(() => window.experienceFirst);
    await expect(
      page.getByRole("status", { name: "Loading page data" }),
    ).toBeVisible();
  } finally {
    releaseA();
    releaseB();
  }
  await page.evaluate(() => window.experienceRequests);
  await expect(
    page.getByRole("status", { name: "Loading page data" }),
  ).toHaveCount(0);
  await page.evaluate(async () => {
    const { default: api } = await import("/src/api/axios.js");
    const controller = new AbortController();
    controller.abort();
    await api
      .get("/__experience/cancelled", { signal: controller.signal })
      .catch(() => {});
  });
  await expect(page.locator(".ui-skeleton")).toHaveCount(0);
  await expect.poll(() => inFlight.size).toBe(0);
});

test("reduced motion keeps loading visible without looping animations", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/api/v1/students",
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  try {
    await page.goto("/students");
    await expect(
      page.getByRole("status", { name: "Loading page data" }),
    ).toBeVisible();
    const styles = await page.evaluate(() => {
      const skeleton = document.querySelector(".ui-skeleton");
      const spinner = document.querySelector(".ui-spinner");
      return {
        shimmer: getComputedStyle(skeleton, "::after").display,
        duration: getComputedStyle(spinner).animationDuration,
        iterations: getComputedStyle(spinner).animationIterationCount,
      };
    });
    expect(styles.shimmer).toBe("none");
    expect(parseFloat(styles.duration)).toBeLessThan(0.01);
    expect(styles.iterations).toBe("1");
    await expect(
      page.getByRole("status").filter({ hasText: "Loading records" }),
    ).toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator("table .ui-skeleton")).toHaveCount(0);
});

test("primary workspace routes render without page errors", async ({
  page,
}) => {
  const inFlight = trackApiRequests(page);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 500)
      errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  for (const route of [
    "/dashboard",
    "/students",
    "/applications",
    "/tasks",
    "/finance",
    "/communications",
    "/agents",
    "/users",
    "/universities",
    "/intakes",
    "/analytics",
    "/restore",
    "/settings",
  ]) {
    await page.goto(route);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(page.locator(".ui-skeleton")).toHaveCount(0);
    await expect.poll(() => inFlight.size).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      route,
    ).toBeFalsy();
  }
  expect(errors).toEqual([]);
});

test("saving feedback stays active until the student draft is persisted", async ({
  page,
}) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/api/v1/students",
    async (route) => {
      if (route.request().method() === "POST") await gate;
      await route.continue();
    },
  );
  try {
    await page.goto("/students/new");
    await page
      .getByLabel("Full Name", { exact: true })
      .fill(`Synthetic loading QA ${Date.now()}`);
    const save = page.getByRole("button", { name: "Save Draft", exact: true });
    await save.click();
    await expect(save).toBeDisabled();
    await expect(save).toHaveAttribute("aria-busy", "true");
    await expect(save.locator(".ui-spinner")).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: /^Saving…$/ }),
    ).toBeVisible();
  } finally {
    release();
  }
  await expect(page).toHaveURL(/students\/[^/]+\/edit/);
  await expect(
    page.getByRole("status").filter({ hasText: /^Saved$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save Draft", exact: true }),
  ).toBeEnabled();
});

test("finance tabs keep pending data distinct from empty results", async ({
  page,
}) => {
  const inFlight = trackApiRequests(page);
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 500)
      failures.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  await page.goto("/finance");
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/api/v1/invoices",
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  try {
    await page.getByRole("navigation", { name: "Finance sections" }).getByRole("link", { name: "Invoices/folios", exact: true })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "Loading invoices" }),
    ).toBeVisible();
    await expect(
      page.getByText("No invoices yet.", { exact: true }),
    ).toHaveCount(0);
  } finally {
    release();
  }
  await expect(
    page.getByRole("status").filter({ hasText: "Loading invoices" }),
  ).toHaveCount(0);
  for (const name of [
    "Accounts/reconciliation",
    "Agent/staff earnings",
    "University commissions/claims",
    "Expenses",
    "Reports",
    "Overview",
  ]) {
    await page.getByRole("navigation", { name: "Finance sections" }).getByRole("link", { name, exact: true }).click();
    await expect(page.locator(".ui-skeleton")).toHaveCount(0);
    await expect.poll(() => inFlight.size).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      name,
    ).toBeFalsy();
  }
  expect(failures).toEqual([]);
});
