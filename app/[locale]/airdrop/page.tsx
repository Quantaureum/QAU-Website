import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import type { PageParams } from "@/lib/types"

import { AirdropEligibilityChecker } from "@/components/AirdropEligibilityChecker"
import { AirdropRegistration } from "@/components/AirdropRegistration"
import PageHero from "@/components/Hero/PageHero/index"
import MainArticle from "@/components/MainArticle"

import { GITHUB_REPO_URL } from "@/lib/constants"

import { Link } from "@/i18n/navigation"

type Props = {
  params: PageParams
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params
  const t = await getTranslations({ locale, namespace: "page-airdrop" })
  return {
    title: t("page-airdrop-title"),
    description: t("page-airdrop-subtitle"),
  }
}

export default async function Page({ params }: Props) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "page-airdrop" })
  return (
    <>
      <PageHero
        variant="no-divider"
        breadcrumbs={{ slug: "airdrop" }}
        heroComponent={
          <div className="relative grid size-full place-items-center">
            <span className="text-6xl">🎁</span>
          </div>
        }
      />
      <MainArticle className="flex flex-col items-center gap-8 py-8">
        {/* Prominent payout reminder: approved registrations are paid by the
            automated distributor on its next ~30-minute batch. */}
        <section
          aria-label={t("ui-payout-headline")}
          className="w-full max-w-2xl rounded-2xl border-2 border-blue-500 bg-blue-50 px-6 py-5 text-center shadow-sm dark:border-blue-400 dark:bg-blue-950/40"
        >
          <h2 className="text-3xl leading-snug font-extrabold tracking-tight text-blue-900 sm:text-4xl dark:text-blue-50">
            {t("ui-payout-headline")}
          </h2>
        </section>
        {/* Trust bar (conversion checklist item 3): four verifiable facts with
            links, directly under the hero. */}
        <ul className="flex w-full max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
          <li>
            <a
              href={GITHUB_REPO_URL}
              className="underline-offset-2 hover:underline"
            >
              🔓 {t("ui-trust-open-source")}
            </a>
          </li>
          <li>
            <a
              href={GITHUB_REPO_URL}
              className="underline-offset-2 hover:underline"
            >
              📜 {t("ui-trust-fix-ledger")}
            </a>
          </li>
          <li>
            <Link
              href="/explorer/"
              className="underline-offset-2 hover:underline"
            >
              ⛓️ {t("ui-trust-onchain")}
            </Link>
          </li>
          <li>🚫 {t("ui-trust-no-signatures")}</li>
        </ul>
        <AirdropRegistration />
        <AirdropEligibilityChecker />
        <div className="w-full max-w-2xl rounded-2xl border border-gray-200 p-6 dark:border-gray-700">
          <h2 className="text-lg font-bold">{t("invite-bonus-title")}</h2>
          <p className="mt-3 text-sm whitespace-pre-line text-gray-600 dark:text-gray-400">
            {t("invite-bonus-body")}
          </p>
        </div>
      </MainArticle>
    </>
  )
}
