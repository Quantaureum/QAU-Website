import fs from "fs"
import path from "path"

import matter from "gray-matter"
import { expect, test } from "@playwright/test"

import { getTranslatedLocales } from "@/lib/i18n/translationRegistry"

const ARTICLE_SLUG = "blog/end-to-end-post-quantum-since-genesis"
const ARTICLE_PATH = path.resolve("public/content", ARTICLE_SLUG, "index.md")
const BLOG_INDEX_PATH = path.resolve("app/[locale]/blog/page.tsx")

test("blog article ships with approved frontmatter and verbatim ending", () => {
  expect(fs.existsSync(ARTICLE_PATH), `${ARTICLE_PATH} must exist`).toBe(true)

  const raw = fs.readFileSync(ARTICLE_PATH, "utf8")
  const { data, content } = matter(raw)

  expect(data.title).toBe("End-to-end post-quantum, since genesis")
  expect(data.lang).toBe("en")
  expect(data.published).toBe("2026-12-16")
  expect(content).toContain("## Start here {#start-here}")
  expect(
    content
      .trimEnd()
      .endsWith(
        "The industry has deadlines to hit. This chain already met its own, at genesis."
      )
  ).toBe(true)
})

test("blog article excludes internal review notes", () => {
  const raw = fs.readFileSync(ARTICLE_PATH, "utf8")

  for (const marker of ["送审", "A3-blog", "只写稿不发布", "红线 6 条"]) {
    expect(raw).not.toContain(marker)
  }
})

test("blog routes are enumerated for the English sitemap", async () => {
  expect(fs.existsSync(BLOG_INDEX_PATH), `${BLOG_INDEX_PATH} must exist`).toBe(
    true
  )
  expect(await getTranslatedLocales(ARTICLE_SLUG)).toEqual(["en"])
  expect(await getTranslatedLocales("/blog/")).toEqual(["en"])
})
