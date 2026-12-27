import { Check, CreditCard, Download } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Badge, buttonStyles, PageContainer, PageHeader, Panel } from '@/components/dashboard/primitives'
import { getAccount, getInvoices } from '@/lib/api/services'
import { formatCurrency, formatDate } from '@/lib/format'
import { requireAccount } from '@/lib/server/account'

export const metadata: Metadata = { title: 'Billing' }

export default async function BillingPage() {
  const [user, account, invoices] = await Promise.all([requireAccount(), getAccount(), getInvoices()])

  return (
    <PageContainer>
      <PageHeader title="Billing" description="Manage your plan, payment method, and invoices." />

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <section className="relative flex flex-col justify-between gap-8 overflow-hidden rounded-2xl bg-inverse p-6 text-inverse-foreground md:p-8">
          <div className="bg-grid absolute inset-0 opacity-10 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden="true" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-sm opacity-70">Current plan</p>
              <h2 className="text-3xl font-semibold">{account.plan}</h2>
            </div>
            <span className="rounded-full bg-highlight px-3 py-1 text-xs font-semibold text-highlight-foreground">Annual · -20%</span>
          </div>
          <ul className="relative grid gap-2 text-sm sm:grid-cols-2">
            {['150M tokens / month', 'Every frontier model', 'Routing & fallbacks', 'Unlimited API keys'].map((f) => (
              <li key={f} className="flex items-center gap-2">
                <Check className="size-4 text-highlight" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm opacity-70">
              $39 / seat / mo · renews {formatDate(account.renewsOn)}
            </p>
            <Link href="/#pricing" className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:brightness-110">
              Change plan
            </Link>
          </div>
        </section>

        <Panel title="Payment method">
          <div className="flex flex-1 flex-col justify-between gap-6 p-5 md:p-6">
            <div className="flex items-center gap-4">
              <span className="inline-flex h-10 w-14 items-center justify-center rounded-lg bg-accent text-primary">
                <CreditCard className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-medium">
                  {account.cardBrand} ending in {account.cardLast4}
                </p>
                <p className="text-sm text-muted-foreground">Expires {account.cardExpiry}</p>
              </div>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <p className="text-muted-foreground">Billing email</p>
              <p className="font-medium">{user.email}</p>
            </div>
            <button type="button" className={buttonStyles.secondary + ' self-start'}>
              Update payment method
            </button>
          </div>
        </Panel>
      </div>

      <Panel title="Invoices">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="px-5 py-3 font-medium md:px-6">Invoice</th>
                <th scope="col" className="px-3 py-3 font-medium">Date</th>
                <th scope="col" className="px-3 py-3 font-medium">Status</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Amount</th>
                <th scope="col" className="px-5 py-3 md:px-6"><span className="sr-only">Download</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-surface">
                  <td className="px-5 py-3.5 font-mono text-xs md:px-6">{inv.id}</td>
                  <td className="px-3 py-3.5 text-muted-foreground">{formatDate(inv.date)}</td>
                  <td className="px-3 py-3.5">
                    <Badge tone={inv.status === 'Paid' ? 'primary' : 'highlight'}>{inv.status}</Badge>
                  </td>
                  <td className="px-3 py-3.5 text-right font-medium">{formatCurrency(inv.amount)}</td>
                  <td className="px-5 py-3.5 text-right md:px-6">
                    <button
                      type="button"
                      className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                      aria-label={`Download ${inv.id}`}
                    >
                      <Download className="size-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </PageContainer>
  )
}
