import { KeyRound, Landmark, Network, ShieldCheck, Timer } from "lucide-react"
import { getTranslations, setRequestLocale } from "next-intl/server"

import type { Lang, PageParams } from "@/lib/types"

import ContentFeedback from "@/components/ContentFeedback"
import ExpandableCard from "@/components/ExpandableCard"
import PageHero from "@/components/Hero/PageHero"
import {
  HighlightCard,
  HighlightStack,
  IconBox,
} from "@/components/HighlightCard"
import MainArticle from "@/components/MainArticle"
import { AccordionContainer } from "@/components/ui/accordion"
import { ButtonLink } from "@/components/ui/buttons/Button"
import {
  Card,
  CardContent,
  CardHeader,
  CardParagraph,
  CardTitle,
} from "@/components/ui/card"
import { Grid } from "@/components/ui/grid"
import Link from "@/components/ui/Link"
import { ListItem, UnorderedList } from "@/components/ui/list"
import { Section } from "@/components/ui/section"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { getAppPageContributorInfo } from "@/lib/utils/contributors"
import { getMetadata } from "@/lib/utils/metadata"

import PageJsonLD from "./page-jsonld"

// Rich-text tag handlers shared by every t.rich call on this page. The hrefs
// live in code (not in the translated strings) so they cannot drift between
// locales.
const externalLinkTags = {
  em: (chunks: React.ReactNode) => <em>{chunks}</em>,
  fips204: (chunks: React.ReactNode) => (
    <Link href="https://csrc.nist.gov/pubs/fips/204/final">{chunks}</Link>
  ),
  fips203: (chunks: React.ReactNode) => (
    <Link href="https://csrc.nist.gov/pubs/fips/203/final">{chunks}</Link>
  ),
  bip360: (chunks: React.ReactNode) => (
    <Link href="https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki">
      {chunks}
    </Link>
  ),
  delving: (chunks: React.ReactNode) => (
    <Link href="https://delvingbitcoin.org/">{chunks}</Link>
  ),
  aaronson: (chunks: React.ReactNode) => (
    <Link href="https://scottaaronson.blog/">{chunks}</Link>
  ),
  odaily: (chunks: React.ReactNode) => (
    <Link href="https://www.odaily.news/zh-CN/post/5214272">{chunks}</Link>
  ),
  ethereumRoadmap: (chunks: React.ReactNode) => (
    <Link href="https://ethereum.org/en/roadmap/">{chunks}</Link>
  ),
}

const internalLinkTags = {
  explorerLink: (chunks: React.ReactNode) => (
    <Link href="/explorer/">{chunks}</Link>
  ),
  walletsLink: (chunks: React.ReactNode) => (
    <Link href="/wallets/">{chunks}</Link>
  ),
}

const Page = async (props: { params: Promise<PageParams> }) => {
  const params = await props.params
  const { locale } = params

  setRequestLocale(locale)

  const t = await getTranslations("page-quantum-resistant")

  const { contributors } = await getAppPageContributorInfo(
    "quantum-resistant",
    locale as Lang
  )

  const answerItems = [
    {
      icon: <ShieldCheck className="size-7 text-accent-a" />,
      title: t("page-quantum-resistant-answer-item-1-title"),
      description: t("page-quantum-resistant-answer-item-1-p"),
    },
    {
      icon: <KeyRound className="size-7 text-accent-b" />,
      title: t("page-quantum-resistant-answer-item-2-title"),
      description: t("page-quantum-resistant-answer-item-2-p"),
    },
    {
      icon: <Timer className="size-7 text-accent-c" />,
      title: t("page-quantum-resistant-answer-item-3-title"),
      description: t("page-quantum-resistant-answer-item-3-p"),
    },
    {
      icon: <Landmark className="size-7 text-accent-a" />,
      title: t("page-quantum-resistant-answer-item-4-title"),
      description: t("page-quantum-resistant-answer-item-4-p"),
    },
    {
      icon: <Network className="size-7 text-accent-b" />,
      title: t("page-quantum-resistant-answer-item-5-title"),
      description: t("page-quantum-resistant-answer-item-5-p"),
    },
  ]

  const clockAnchors = [
    {
      title: t("page-quantum-resistant-clock-anchor-1-title"),
      description: t.rich(
        "page-quantum-resistant-clock-anchor-1-p",
        externalLinkTags
      ),
    },
    {
      title: t("page-quantum-resistant-clock-anchor-2-title"),
      description: t.rich(
        "page-quantum-resistant-clock-anchor-2-p",
        externalLinkTags
      ),
    },
    {
      title: t("page-quantum-resistant-clock-anchor-3-title"),
      description: t.rich(
        "page-quantum-resistant-clock-anchor-3-p",
        externalLinkTags
      ),
    },
  ]

  return (
    <>
      <PageJsonLD locale={locale} contributors={contributors} />

      <PageHero
        breadcrumbs={{ slug: "quantum-resistant" }}
        title={t("page-quantum-resistant-hero-title")}
        description={t("page-quantum-resistant-hero-description")}
        buttons={[
          <ButtonLink key="explorer" href="/explorer/">
            {t("page-quantum-resistant-hero-button-explorer")}
          </ButtonLink>,
          <ButtonLink
            key="what-is"
            href="/what-is-quantaureum/"
            variant="outline"
          >
            {t("page-quantum-resistant-hero-button-what-is")}
          </ButtonLink>,
        ]}
      />

      <main className="space-y-space-3x pb-page">
        <MainArticle className="flow *:[section]:px-page">
          {/* Rumor vs reality */}
          <Section id="rumor-vs-reality">
            <h2>{t("page-quantum-resistant-rumor-reality-title")}</h2>
            <p className="max-w-3xl text-lg">
              {t("page-quantum-resistant-rumor-reality-intro")}
            </p>
            <Grid balanced={2}>
              <Card>
                <CardHeader>
                  <CardTitle>
                    {t("page-quantum-resistant-rumor-card-title")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardParagraph>
                    {t("page-quantum-resistant-rumor-card-p1")}
                  </CardParagraph>
                  <CardParagraph>
                    {t("page-quantum-resistant-rumor-card-p2")}
                  </CardParagraph>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>
                    {t("page-quantum-resistant-reality-card-title")}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardParagraph>
                    {t.rich(
                      "page-quantum-resistant-reality-card-p1",
                      externalLinkTags
                    )}
                  </CardParagraph>
                  <CardParagraph>
                    {t.rich(
                      "page-quantum-resistant-reality-card-p2",
                      externalLinkTags
                    )}
                  </CardParagraph>
                  <CardParagraph>
                    {t.rich(
                      "page-quantum-resistant-reality-card-p3",
                      externalLinkTags
                    )}
                  </CardParagraph>
                </CardContent>
              </Card>
            </Grid>
          </Section>

          {/* The quantum clock is real */}
          <Section id="quantum-clock">
            <h2>{t("page-quantum-resistant-clock-title")}</h2>
            <p className="max-w-3xl text-lg">
              {t("page-quantum-resistant-clock-intro")}
            </p>
            <Grid columns={3} fit>
              {clockAnchors.map((anchor) => (
                <Card key={anchor.title}>
                  <CardHeader>
                    <CardTitle>{anchor.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardParagraph>{anchor.description}</CardParagraph>
                  </CardContent>
                </Card>
              ))}
            </Grid>
            <h3>{t("page-quantum-resistant-hnd-title")}</h3>
            <p className="max-w-3xl">{t("page-quantum-resistant-hnd-p1")}</p>
            <p className="max-w-3xl">{t("page-quantum-resistant-hnd-p2")}</p>
          </Section>

          {/* What we did instead */}
          <Section id="what-we-did">
            <h2>{t("page-quantum-resistant-answer-title")}</h2>
            <p className="max-w-3xl text-lg">
              {t("page-quantum-resistant-answer-intro")}
            </p>
            <HighlightStack>
              {answerItems.map((item) => (
                <HighlightCard key={item.title}>
                  <IconBox>{item.icon}</IconBox>
                  <CardContent spacing="md">
                    <CardTitle>{item.title}</CardTitle>
                    <CardParagraph>{item.description}</CardParagraph>
                  </CardContent>
                </HighlightCard>
              ))}
            </HighlightStack>
          </Section>

          {/* Comparison table */}
          <Section id="comparison">
            <h2>{t("page-quantum-resistant-comparison-title")}</h2>
            <p className="max-w-3xl text-lg">
              {t("page-quantum-resistant-comparison-intro")}
            </p>
            <Table variant="simple">
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {t("page-quantum-resistant-comparison-header-network")}
                  </TableHead>
                  <TableHead>
                    {t("page-quantum-resistant-comparison-header-signatures")}
                  </TableHead>
                  <TableHead>
                    {t("page-quantum-resistant-comparison-header-status")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-bitcoin-network")}
                  </TableCell>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-bitcoin-signatures")}
                  </TableCell>
                  <TableCell>
                    {t.rich(
                      "page-quantum-resistant-comparison-bitcoin-status",
                      externalLinkTags
                    )}
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-ethereum-network")}
                  </TableCell>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-ethereum-signatures")}
                  </TableCell>
                  <TableCell>
                    {t.rich(
                      "page-quantum-resistant-comparison-ethereum-status",
                      externalLinkTags
                    )}
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-qau-network")}
                  </TableCell>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-qau-signatures")}
                  </TableCell>
                  <TableCell>
                    {t("page-quantum-resistant-comparison-qau-status")}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Section>

          {/* FAQ */}
          <Section id="faq">
            <h2>{t("page-quantum-resistant-faq-title")}</h2>
            <AccordionContainer>
              <ExpandableCard title={t("page-quantum-resistant-faq-1-title")}>
                <p>{t("page-quantum-resistant-faq-1-p1")}</p>
              </ExpandableCard>
              <ExpandableCard title={t("page-quantum-resistant-faq-2-title")}>
                <p>{t("page-quantum-resistant-faq-2-p1")}</p>
              </ExpandableCard>
              <ExpandableCard title={t("page-quantum-resistant-faq-3-title")}>
                <p>{t("page-quantum-resistant-faq-3-p1")}</p>
              </ExpandableCard>
              <ExpandableCard title={t("page-quantum-resistant-faq-4-title")}>
                <p>
                  {t.rich("page-quantum-resistant-faq-4-p1", internalLinkTags)}
                </p>
              </ExpandableCard>
            </AccordionContainer>
          </Section>

          {/* Sources */}
          <Section id="sources">
            <h2>{t("page-quantum-resistant-sources-title")}</h2>
            <p>{t("page-quantum-resistant-sources-intro")}</p>
            <UnorderedList>
              {[
                "page-quantum-resistant-sources-1",
                "page-quantum-resistant-sources-2",
                "page-quantum-resistant-sources-3",
                "page-quantum-resistant-sources-4",
                "page-quantum-resistant-sources-5",
                "page-quantum-resistant-sources-6",
              ].map((key) => (
                <ListItem key={key}>{t.rich(key, externalLinkTags)}</ListItem>
              ))}
            </UnorderedList>
          </Section>
        </MainArticle>

        {/* End-of-page actions */}
        <div className="px-page">
          <ContentFeedback />
        </div>
      </main>
    </>
  )
}

export async function generateMetadata(props: {
  params: Promise<{ locale: string }>
}) {
  const params = await props.params
  const { locale } = params

  setRequestLocale(locale)

  const t = await getTranslations("page-quantum-resistant")

  return await getMetadata({
    locale,
    slug: ["quantum-resistant"],
    title: t("page-quantum-resistant-meta-title"),
    description: t("page-quantum-resistant-meta-description"),
  })
}

export default Page
