import { getTranslations } from "next-intl/server"

import type { FileContributor, Lang } from "@/lib/types"

import PageJsonLD from "@/components/PageJsonLD"

import { normalizeUrlForJsonLd } from "@/lib/utils/url"

import { BASE_GRAPH_NODES } from "@/lib/jsonld/constants"
import { REFERENCE } from "@/lib/jsonld/references"

export default async function QuantumResistantPageJsonLD({
  locale,
  contributors,
}: {
  locale: Lang | undefined
  contributors: FileContributor[]
}) {
  const t = await getTranslations("page-quantum-resistant")

  const url = normalizeUrlForJsonLd(locale, `/quantum-resistant/`)

  const contributorList = contributors.map((contributor) => ({
    "@type": "Person",
    name: contributor.login,
    url: contributor.html_url,
  }))

  const webPageId = { "@id": url }
  const articleId = { "@id": `${url}#quantum-resistant` }

  // FAQ answers may contain rich-text tags from the message catalogs; strip
  // them so the structured data carries plain text only.
  const faqAnswer = (key: string) => {
    const raw = t.raw(key)
    return typeof raw === "string" ? raw.replace(/<[^>]*>/g, "") : ""
  }

  const faqItems = [1, 2, 3, 4].map((idx) => ({
    "@type": "Question",
    name: t(`page-quantum-resistant-faq-${idx}-title`),
    acceptedAnswer: {
      "@type": "Answer",
      text: faqAnswer(`page-quantum-resistant-faq-${idx}-p1`),
    },
  }))

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      ...BASE_GRAPH_NODES,
      {
        "@type": "WebPage",
        ...webPageId,
        name: t("page-quantum-resistant-meta-title"),
        description: t("page-quantum-resistant-meta-description"),
        url,
        inLanguage: locale,
        contributor: contributorList,
        author: [REFERENCE.QUANTAUREUM_COMMUNITY],
        isPartOf: REFERENCE.QUANTAUREUM_ORG_WEBSITE,
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: normalizeUrlForJsonLd(locale, "/"),
            },
            {
              "@type": "ListItem",
              position: 2,
              name: t("page-quantum-resistant-hero-title"),
              item: url,
            },
          ],
        },
        publisher: REFERENCE.QUANTAUREUM_ORG,
        reviewedBy: REFERENCE.QUANTAUREUM_ORG,
        mainEntity: articleId,
      },
      {
        "@type": "Article",
        ...articleId,
        isPartOf: webPageId,
        headline: t("page-quantum-resistant-hero-title"),
        description: t("page-quantum-resistant-meta-description"),
        image: "https://quantaureum.com/images/qau.png",
        author: [REFERENCE.QUANTAUREUM_COMMUNITY],
        publisher: REFERENCE.QUANTAUREUM_ORG,
        contributor: contributorList,
        about: {
          "@type": "Thing",
          name: "Post-quantum cryptography",
          description:
            "Cryptographic algorithms resistant to attacks by quantum computers, standardized by NIST as ML-DSA (FIPS 204) and ML-KEM (FIPS 203)",
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        mainEntity: faqItems,
      },
    ],
  }

  return <PageJsonLD structuredData={jsonLd} />
}
