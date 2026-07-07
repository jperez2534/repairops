"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: string;
  subtype: string;
  balance: number;
}

interface TrialBalance {
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
}

const TYPE_ORDER = ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"];

function currency(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function FinancialsPage() {
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialBalance | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/accounting/accounts?balances=true")
      .then((r) => r.json())
      .then((res) => {
        setAccounts(res.data ?? []);
        setTrialBalance(res.trialBalance ?? null);
      })
      .finally(() => setLoading(false));
  }, []);

  const sumByType = (type: string) =>
    accounts.filter((a) => a.type === type).reduce((s, a) => s + a.balance, 0);

  const assets = sumByType("ASSET");
  const liabilities = sumByType("LIABILITY");
  const income = sumByType("INCOME");
  const expense = sumByType("EXPENSE");
  const netIncome = income - expense;

  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Financials</h1>
            <p className="text-sm text-muted-foreground">
              General ledger &amp; chart of accounts
            </p>
          </div>
          <DashboardNav active="/dashboard/financials" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {loading ? (
          <div className="py-12 text-center text-muted-foreground">
            Loading financials...
          </div>
        ) : accounts.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No accounts yet. Seed the database to provision the chart of accounts.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <MetricCard title="Total Assets" value={currency(assets)} />
              <MetricCard title="Total Liabilities" value={currency(liabilities)} />
              <MetricCard title="Income (YTD)" value={currency(income)} />
              <MetricCard
                title="Net Income"
                value={currency(netIncome)}
                accent={netIncome >= 0 ? "text-green-600" : "text-red-600"}
              />
            </div>

            {trialBalance && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Trial Balance</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-8 text-sm">
                  <div>
                    <span className="text-muted-foreground">Total Debits: </span>
                    <span className="font-medium">
                      {currency(trialBalance.totalDebit)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Total Credits: </span>
                    <span className="font-medium">
                      {currency(trialBalance.totalCredit)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Status: </span>
                    <span
                      className={
                        trialBalance.balanced
                          ? "font-medium text-green-600"
                          : "font-medium text-red-600"
                      }
                    >
                      {trialBalance.balanced ? "Balanced" : "Out of balance"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}

            {TYPE_ORDER.map((type) => {
              const rows = accounts.filter((a) => a.type === type);
              if (rows.length === 0) return null;
              return (
                <Card key={type}>
                  <CardHeader>
                    <CardTitle className="text-base capitalize">
                      {type.toLowerCase()}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left text-muted-foreground">
                          <th className="py-2 font-medium">Code</th>
                          <th className="py-2 font-medium">Account</th>
                          <th className="py-2 text-right font-medium">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((a) => (
                          <tr key={a.id} className="border-b last:border-0">
                            <td className="py-2 text-muted-foreground">{a.code}</td>
                            <td className="py-2">{a.name}</td>
                            <td className="py-2 text-right font-medium">
                              {currency(a.balance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              );
            })}
          </>
        )}
      </main>
    </div>
  );
}

function MetricCard({
  title,
  value,
  accent,
}: {
  title: string;
  value: string;
  accent?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className={`text-2xl font-bold ${accent ?? ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
