import { expect, test } from "@playwright/test";

const API_BASE_URL = "http://localhost:8080";

test("add a friend, accept the request live, and message them", async ({
  page,
  browser,
  request,
}) => {
  const unique = `${Date.now()}-${test.info().workerIndex}`;
  const password = "hunter22properpassword";
  const usernameA = `e2efra${unique}`;
  const usernameB = `e2efrb${unique}`;

  const registerA = await request.post(`${API_BASE_URL}/auth/register`, {
    data: {
      username: usernameA,
      email: `e2e-fr-a-${unique}@example.com`,
      password,
    },
  });
  expect(registerA.ok()).toBeTruthy();

  const registerB = await request.post(`${API_BASE_URL}/auth/register`, {
    data: {
      username: usernameB,
      email: `e2e-fr-b-${unique}@example.com`,
      password,
    },
  });
  expect(registerB.ok()).toBeTruthy();

  // --- A logs in and sends a friend request to B by exact username ---
  await page.goto("/login");
  await page.getByLabel("Email").fill(`e2e-fr-a-${unique}@example.com`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("link", { name: "Friends" }).click();
  await expect(page).toHaveURL(/\/app\/friends$/);
  await expect(page.getByText("No pending requests.")).toBeVisible();

  await page.getByRole("button", { name: "Add friend" }).click();
  await page.getByLabel("Username").fill(usernameB);
  await expect(page.getByText(usernameB)).toBeVisible();
  await page.getByRole("button", { name: "Send request" }).click();
  // The success toast auto-dismisses after 4s and races with parallel test
  // workers, so the modal closing (the persistent, load-bearing outcome) is
  // the assertion here rather than the toast's transient visibility.
  await expect(
    page.getByRole("dialog", { name: "Add friend" }),
  ).not.toBeVisible();

  // --- B logs in (separate browser context) and sees the incoming request ---
  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await pageB.goto("/login");
  await pageB.getByLabel("Email").fill(`e2e-fr-b-${unique}@example.com`);
  await pageB.getByLabel("Password").fill(password);
  await pageB.getByRole("button", { name: "Log in" }).click();
  await expect(pageB).toHaveURL(/\/app$/);

  await pageB.getByRole("link", { name: "Friends" }).click();
  await expect(pageB).toHaveURL(/\/app\/friends$/);
  await expect(pageB.getByText(usernameA)).toBeVisible();
  await pageB.getByRole("button", { name: "Accept" }).click();

  // --- A's pending-requests badge and friends list update live over the gateway ---
  await expect(
    page
      .getByRole("link", { name: "Friends" })
      .getByTestId("pending-friend-requests-badge"),
  ).not.toBeVisible();
  await expect(page.getByText(usernameB).last()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Message", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Message", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/dm\/.+/);

  const messageText = `hello from friends e2e ${unique}`;
  await page.getByLabel("Message", { exact: true }).fill(messageText);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(messageText)).toBeVisible();

  await contextB.close();
});
