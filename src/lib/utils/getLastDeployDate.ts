import published from "@/data/published.json"

// "Website last updated" tracks the deploy: next.config.js bakes
// NEXT_PUBLIC_BUILD_DATE once per build, so the footer shows when the running
// bundle was built rather than the stale committed published.json value
// (updated only on version bumps). Pinned in visual-test builds: a changing
// date reflows the footer and flakes every Chromatic snapshot.
export const getLastDeployDate = () =>
  process.env.IS_VISUAL_TEST === "true"
    ? "2024-01-01T00:00:00.000Z"
    : process.env.NEXT_PUBLIC_BUILD_DATE ||
      new Date(published.date).toISOString()
