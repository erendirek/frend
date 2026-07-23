import { expect, test } from "@playwright/test";

const API_BASE_URL = "http://localhost:8080";

test("search for a user, start a DM, and send a message", async ({
  page,
  request,
}) => {
  const unique = `${Date.now()}-${test.info().workerIndex}`;
  const password = "hunter22properpassword";
  const usernameA = `e2edma${unique}`;
  const usernameB = `e2edmb${unique}`;

  const registerA = await request.post(`${API_BASE_URL}/auth/register`, {
    data: {
      username: usernameA,
      email: `e2e-dm-a-${unique}@example.com`,
      password,
    },
  });
  expect(registerA.ok()).toBeTruthy();

  const registerB = await request.post(`${API_BASE_URL}/auth/register`, {
    data: {
      username: usernameB,
      email: `e2e-dm-b-${unique}@example.com`,
      password,
    },
  });
  expect(registerB.ok()).toBeTruthy();

  await page.goto("/login");
  await page.getByLabel("Email").fill(`e2e-dm-a-${unique}@example.com`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("link", { name: "Direct messages" }).click();
  await expect(page).toHaveURL(/\/app\/dm$/);

  await page.getByRole("button", { name: "New direct message" }).click();
  await page.getByLabel("Search users").fill(usernameB);
  await page.getByRole("button", { name: usernameB }).click();
  await expect(page).toHaveURL(/\/app\/dm\/.+/);

  const messageText = `hello from dm e2e ${unique}`;
  await page.getByLabel("Message", { exact: true }).fill(messageText);
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(messageText)).toBeVisible();
});
