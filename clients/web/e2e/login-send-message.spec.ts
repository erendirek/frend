import { expect, test } from "@playwright/test";

const API_BASE_URL = "http://localhost:8080";

test("login, send a message, and see it appear", async ({ page, request }) => {
  const unique = `${Date.now()}-${test.info().workerIndex}`;
  const email = `e2e-${unique}@example.com`;
  const username = `e2e${unique}`;
  const password = "hunter22properpassword";

  const registerResponse = await request.post(`${API_BASE_URL}/auth/register`, {
    data: { username, email, password },
  });
  expect(registerResponse.ok()).toBeTruthy();
  const { access_token: accessToken } = await registerResponse.json();

  const guildResponse = await request.post(`${API_BASE_URL}/guilds`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { name: `E2E Guild ${unique}` },
  });
  expect(guildResponse.ok()).toBeTruthy();
  const guild = await guildResponse.json();

  const channelResponse = await request.post(
    `${API_BASE_URL}/guilds/${guild.id}/channels`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { name: "general" },
    },
  );
  expect(channelResponse.ok()).toBeTruthy();
  const channel = await channelResponse.json();

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto(`/app/${guild.id}/${channel.id}`);
  await expect(page.getByText("general", { exact: false })).toBeVisible();

  const messageText = `hello from e2e ${unique}`;
  await page.getByLabel("Message", { exact: true }).fill(messageText);
  await page.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText(messageText)).toBeVisible();
});
