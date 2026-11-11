// Reaches the running app's auth store from a test, without reloading the page.
// The store module is addressed by the URL the dev server gave it: Vite appends ?t=<time> to modules edited since the server
// started, so importing the bare '/src/store/authStore.js' can load a second, unrelated store that the app never reads.
export async function authStoreUrl(page) {
  const url = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).find((name) => /\/src\/store\/authStore\.js/.test(name)));
  if (!url) throw new Error('The app has not loaded its auth store yet');
  return url;
}

export async function setAuthInPage(page, user, token) {
  const url = await authStoreUrl(page);
  await page.evaluate(async (args) => { const { useAuthStore } = await import(args.url); useAuthStore.getState().setAuth(args.user, args.token); }, { url, user, token });
}
