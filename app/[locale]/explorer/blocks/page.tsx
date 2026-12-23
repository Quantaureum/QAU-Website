import { getTranslations, setRequestLocale } from "next-intl/server"

import type { PageParams } from "@/lib/types"

import {
  dateFromHex,
  gasFromHex,
  hexToNumber,
  hexToTimestamp,
  shortHash,
  timeAgo,
} from "@/components/Explorer/format"

import { getMetadata } from "@/lib/utils/metadata"

import { Link } from "@/i18n/navigation"
import { getRecentBlocks } from "@/lib/explorer/api"
import { QAU_MAINNET } from "@/lib/explorer/config"
import { explorerPageRateLimited } from "@/lib/explorer/pageGuard"

export const dynamic = "force-dynamic"

export default async function BlocksPage(props: {
  params: Promise<PageParams>
  searchParams: Promise<{ page?: string; limit?: string }>
}) {
  const { locale } = await props.params
  const { page: pageParam, limit: limitParam } = await props.searchParams
  setRequestLocale(locale)
  const t = await getTranslations("page-explorer")

  const page = Math.max(1, Number(pageParam ?? 1) || 1)
  const limit = Math.min(50, Math.max(10, Number(limitParam ?? 25) || 25))
  // A render fans out to ~limit+2 upstream RPC calls — charge them to the
  // shared per-IP explorer budget (the same one the API routes use) and
  // render the empty state without upstream work when the budget is spent.
  const limited = await explorerPageRateLimited(limit + 2)
  const result = limited
    ? { blocks: [], totalBlocks: 0, page, limit, totalPages: 0 }
    : await getRecentBlocks("mainnet", limit, page)
  const totalPages = result.totalPages

  return (
    <main className="mx-auto w-full max-w-6xl px-page py-page-2x">
      <nav className="mb-6 text-sm text-body-medium">
        <Link href="/explorer/" className="hover:underline">
          {t("page-explorer-breadcrumb-explorer")}
        </Link>{" "}
        / {t("page-explorer-breadcrumb-blocks")}
      </nav>
      <h1 className="mb-2 text-4xl font-bold tracking-tight">
        {t("page-explorer-breadcrumb-blocks")}
      </h1>
      <p className="mb-8 text-body-medium">
        {QAU_MAINNET.name} · {result.totalBlocks.toLocaleString()}{" "}
        {t("page-explorer-blocks")}
      </p>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-body-medium">
            <tr>
              <th className="p-3">{t("page-explorer-block")}</th>
              <th className="p-3">{t("page-explorer-age")}</th>
              <th className="p-3">{t("page-explorer-timestamp")}</th>
              <th className="p-3">{t("page-explorer-miner")}</th>
              <th className="p-3">{t("page-explorer-txs")}</th>
              <th className="p-3">{t("page-explorer-gas-used")}</th>
              <th className="p-3">{t("page-explorer-gas-limit")}</th>
            </tr>
          </thead>
          <tbody>
            {result.blocks.map((b) => (
              <tr key={b.hash} className="border-b border-border last:border-0">
                <td className="p-3 font-mono">
                  <Link
                    href={`/explorer/block/${hexToNumber(b.number)}/`}
                    className="font-medium text-primary hover:underline"
                  >
                    {hexToNumber(b.number).toLocaleString()}
                  </Link>
                </td>
                <td className="p-3">{timeAgo(hexToTimestamp(b.timestamp))}</td>
                <td className="p-3 font-mono text-xs">
                  {dateFromHex(b.timestamp)}
                </td>
                <td className="p-3 font-mono text-xs">
                  {shortHash(b.miner, 10, 8)}
                </td>
                <td className="p-3">{b.transactionCount}</td>
                <td className="p-3 font-mono">{gasFromHex(b.gasUsed)}</td>
                <td className="p-3 font-mono">{gasFromHex(b.gasLimit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="mt-6 flex items-center justify-between text-sm">
        {page > 1 ? (
          <Link
            href={`/explorer/blocks/?page=${page - 1}&limit=${limit}`}
            className="rounded-md border border-border px-4 py-2 font-semibold hover:bg-background-highlight"
          >
            ← {t("page-explorer-newer")}
          </Link>
        ) : (
          <span />
        )}
        <span className="text-body-medium">
          {t("page-explorer-page-of", { page, total: totalPages })}
        </span>
        {page < totalPages ? (
          <Link
            href={`/explorer/blocks/?page=${page + 1}&limit=${limit}`}
            className="rounded-md border border-border px-4 py-2 font-semibold hover:bg-background-highlight"
          >
            {t("page-explorer-older")} →
          </Link>
        ) : (
          <span />
        )}
      </div>
    </main>
  )
}

export async function generateMetadata(props: { params: Promise<PageParams> }) {
  const { locale } = await props.params
  setRequestLocale(locale)
  return getMetadata({
    locale,
    slug: ["explorer", "blocks"],
    title: "Blocks — QAU Explorer",
    description: "Browse QAU blocks.",
  })
}
