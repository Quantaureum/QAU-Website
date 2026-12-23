import { readFile } from "fs/promises"
import path from "path"

import { DEFAULT_LOCALE } from "../constants"

const assertSafeSlug = (slug: string): void => {
  if (slug.includes("\0") || slug.includes("\\") || path.isAbsolute(slug)) {
    throw new Error("Invalid content slug")
  }
  if (slug.split("/").some((segment) => segment === ".." || segment === ".")) {
    throw new Error("Invalid content slug")
  }
}

const resolveWithin = (root: string, slug: string): string => {
  const resolvedRoot = path.resolve(root)
  const target = path.resolve(resolvedRoot, slug, "index.md")
  if (!target.startsWith(resolvedRoot + path.sep)) {
    throw new Error("Content path escapes content root")
  }
  return target
}

export const importMd = async (locale: string, slug: string) => {
  assertSafeSlug(slug)
  const contentPath = path.join(process.cwd(), "public/content")

  if (locale === DEFAULT_LOCALE) {
    const filePath = resolveWithin(contentPath, slug)
    const markdown = await readFile(filePath, "utf-8")
    return { markdown, isTranslated: true }
  }

  // Try translated version first
  const translatedPath = resolveWithin(
    path.join(contentPath, "translations", locale),
    slug
  )
  try {
    const markdown = await readFile(translatedPath, "utf-8")
    return { markdown, isTranslated: true }
  } catch {
    // Fall back to English
    const defaultPath = resolveWithin(contentPath, slug)
    const markdown = await readFile(defaultPath, "utf-8")
    return { markdown, isTranslated: false }
  }
}
