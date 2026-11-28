import type { Metadata } from "next";
import { pageStaff } from "@/lib/auth";
import { getRules } from "@/lib/rules";
import { rateHistory } from "@/lib/adminSettings";
import { plain } from "@/lib/util";
import SettingsForm from "@/components/SettingsForm";
export const metadata: Metadata = { title: "Rules & exchange rate" };
export default async function Settings() {
  await pageStaff("/admin/settings", "admin");
  const [rules, rates] = await Promise.all([getRules(), rateHistory()]);
  return (<><div className="admin-top"><div><h1 className="h1">Business rules &amp; exchange rate</h1><p className="muted sm">Rates and thresholds from Annexe A are settings, not hard-coded values. Changes apply to new carts and orders immediately.</p></div></div><SettingsForm rules={plain(rules)} rates={plain(rates)} /></>);
}
