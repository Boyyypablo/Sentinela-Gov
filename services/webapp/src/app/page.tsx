"use client";

import { DashboardStats } from "@/components/DashboardStats";
import { DispararColetas } from "@/components/DispararColetas";
import { DespesasChart } from "@/components/DespesasChart";
import { DespesasList } from "@/components/DespesasList";
import { AnomaliasList } from "@/components/AnomaliasList";

export default function Home() {
  return (
    <main className="dashboard">
      <header className="header">
        <h1>Sentinela-Gov</h1>
        <p>Monitoramento de fundos públicos</p>
      </header>

      <section className="section">
        <DashboardStats />
      </section>

      <section className="section">
        <DispararColetas />
      </section>

      <section className="section charts">
        <DespesasChart />
      </section>

      <section className="section">
        <DespesasList />
      </section>

      <section className="section">
        <AnomaliasList />
      </section>
    </main>
  );
}
