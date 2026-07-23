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
  const { access_token: tokenA } = await registerA.json();

  const registerB = await request.post(`${API_BASE_URL}/auth/register`, {
    data: {
      username: usernameB,
      email: `e2e-dm-b-${unique}@example.com`,
      password,
    },
  });
  expect(registerB.ok()).toBeTruthy();
  const { access_token: tokenB } = await registerB.json();

  const meB = await request.get(`${API_BASE_URL}/me`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  expect(meB.ok()).toBeTruthy();
  const { id: idB } = await meB.json();

  // `/users/search` only returns accepted friends (Phase 5.5), so A and B
  // must be friends before A can find B to start a DM.
  const sendRequest = await request.post(`${API_BASE_URL}/friends/requests`, {
    headers: { Authorization: `Bearer ${tokenA}` },
    data: { user_id: idB },
  });
  expect(sendRequest.ok()).toBeTruthy();
  const meA = await request.get(`${API_BASE_URL}/me`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  expect(meA.ok()).toBeTruthy();
  const { id: idA } = await meA.json();
  const acceptRequest = await request.post(
    `${API_BASE_URL}/friends/requests/${idA}/accept`,
    { headers: { Authorization: `Bearer ${tokenB}` } },
  );
  expect(acceptRequest.ok()).toBeTruthy();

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
