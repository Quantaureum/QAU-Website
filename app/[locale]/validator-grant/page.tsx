import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import type { PageParams } from "@/lib/types"

import MainArticle from "@/components/MainArticle"
import ValidatorGrantForm from "@/components/ValidatorGrantForm"

import { getCountryList } from "@/lib/validatorGrant/countries"

type Props = {
  params: PageParams
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params
  const t = await getTranslations({ locale, namespace: "page-validator-grant" })
  return {
    title: t("meta-title"),
    description: t("meta-description"),
  }
}

export default async function Page({ params }: Props) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "page-validator-grant" })
  const countries = getCountryList(locale)

  return (
    <MainArticle className="mx-auto w-full max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-4 text-base text-gray-600 dark:text-gray-400">
        {t("subtitle")}
      </p>

      <section className="mt-8 rounded-2xl border border-gray-200 p-5 dark:border-gray-700">
        <h2 className="text-xl font-bold">{t("facts-heading")}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>{t("fact-validators")}</li>
          <li>{t("fact-per-country")}</li>
          <li>{t("fact-reward")}</li>
          <li>{t("fact-tranches")}</li>
          <li>{t("fact-source")}</li>
        </ul>
      </section>

      <section className="mt-6 rounded-2xl border border-gray-200 p-5 dark:border-gray-700">
        <h2 className="text-xl font-bold">{t("requirements-heading")}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>{t("req-validator")}</li>
          <li>{t("req-stake")}</li>
          <li>{t("req-specs")}</li>
          <li>{t("req-full")}</li>
          <li>{t("req-stable")}</li>
          <li>{t("req-country")}</li>
        </ul>
      </section>

      <section className="mt-6 rounded-2xl border border-gray-200 p-5 dark:border-gray-700">
        <h2 className="text-xl font-bold">{t("how-heading")}</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
          <li>{t("how-step1")}</li>
          <li>{t("how-step2")}</li>
          <li>{t("how-step3")}</li>
        </ol>
        <p className="mt-3 text-sm">
          <a
            className="underline underline-offset-2"
            href="https://github.com/Quantaureum/qau/blob/main/docs/validator-onboarding-guide.md"
            target="_blank"
            rel="noreferrer"
          >
            {t("guide-link")}
          </a>
        </p>
      </section>

      <section className="mt-6 rounded-2xl border border-gray-200 p-5 dark:border-gray-700">
        <h2 className="text-xl font-bold">{t("terms-heading")}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>{t("terms-1")}</li>
          <li>{t("terms-2")}</li>
          <li>{t("terms-3")}</li>
          <li>{t("terms-4")}</li>
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-2xl font-bold">{t("apply-heading")}</h2>
        <ValidatorGrantForm countries={countries} />
      </section>
    </MainArticle>
  )
}
