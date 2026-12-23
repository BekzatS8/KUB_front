"use client";

import { DealsSection } from "@/components/deals/deals-section";
import OperatorLeadsPage from "@/components/leads/operator-leads-page";
import { useRoleCode } from "@/lib/use-role-code";

// «Лиды»: канбан и список. Оператор колл-центра работает со своим списком без
// воронок отделов (ТЗ «доработки CRM КУБ», п.5).
export default function LeadsPage() {
  const roleCode = useRoleCode();
  if (!roleCode) return null;
  return roleCode === "operator" ? <OperatorLeadsPage /> : <DealsSection section="leads" />;
}
