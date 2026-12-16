import fs from "fs"
import path from "path"

import matter from "gray-matter"
import { getTranslations, setRequestLocale } from "next-intl/server"

import type { Lang, PageParams } from "@/lib/types"

import { PageHero } from "@/components/Hero"
import MainArticle from "@/components/MainArticle"
import {
  Card,
  CardContent,
  CardParagraph,
  CardTitle,
} from "@/components/ui/card"
import { Stack } from "@/components/ui/flex"

import { formatDate } from "@/lib/utils/date"
import { getMetadata } from "@/lib/utils/metadata"

import PageJsonLD from "./page-jsonld"

const BLOG_CONTENT_DIR = path.join(process.cwd(), "public/content/blog")

type BlogPost = {
  href: string
  title: string
  description: string
  published: string
}

const getBlogPosts = (): BlogPost[] => {
  if (!fs.existsSync(BLOG_CONTENT_DIR)) return []

  return fs
    .readdirSync(BLOG_CONTENT_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const filePath = path.join(BLOG_CONTENT_DIR, entry.name, "index.md")
      if (!fs.existsSync(filePath)) return null

      const { data } = matter(fs.readFileSync(filePath, "utf8"))
      return {
        href: `/blog/${entry.name}/`,
        title: String(data.title ?? entry.name),
        description: String(data.description ?? ""),
        published: data.published ? String(data.published) : "",
      }
    })
    .filter((post): post is BlogPost => post !== null)
    .sort((a, b) => b.published.localeCompare(a.published))
}

const Page = async (props: { params: Promise<PageParams> }) => {
  const params = await props.params
  const { locale } = params
  setRequestLocale(locale)

  const t = await getTranslations("page-blog")
  const posts = getBlogPosts()

  return (
    <>
      <PageJsonLD locale={locale} />
      <PageHero
        breadcrumbs={{ slug: "blog" }}
        title={t("page-blog-title")}
        description={t("page-blog-description")}
      />
      <MainArticle className="px-page pb-page">
        <Stack className="gap-6">
          {posts.map((post) => (
            <Card key={post.href} href={post.href}>
              <CardContent spacing="md">
                {post.published && (
                  <p className="text-sm text-body-medium">
                    <time dateTime={post.published}>
                      {formatDate(post.published, locale)}
                    </time>
                  </p>
                )}
                <CardTitle>{post.title}</CardTitle>
                <CardParagraph>{post.description}</CardParagraph>
              </CardContent>
            </Card>
          ))}
        </Stack>
      </MainArticle>
    </>
  )
}

export async function generateMetadata(props: {
  params: Promise<{ locale: Lang }>
}) {
  const params = await props.params
  const { locale } = params

  setRequestLocale(locale)

  const t = await getTranslations("page-blog")

  return await getMetadata({
    locale,
    slug: ["blog"],
    title: t("page-blog-meta-title"),
    description: t("page-blog-meta-description"),
  })
}

export default Page
