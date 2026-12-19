import { useState } from "react";
import RemoteSupportHistory from "@/components/help/RemoteSupportHistory";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useTranslation } from "@/hooks/useTranslation";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import UserManualContent from "@/components/help/UserManualContent";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BookOpen, HelpCircle, Mail, History, ExternalLink, Gauge, Smartphone, ShieldCheck, RefreshCw, Download, Rocket, Cpu, Zap, TrendingUp, ClipboardList, Home, FileText, Database, Users } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useTenant } from "@/hooks/useTenant";
import { useUpdateCheck } from "@/hooks/useUpdateCheck";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

import { formatAppVersion, formatAppVersionDetails } from "@/lib/appVersion";

type ManualChapter = "gettingStarted" | "locationManagement" | "floorManagement" | "energyAnalysis" | "meterManagement" | "mobileApp" | "automation" | "evCharging" | "integrations" | "arbitrageTrading" | "tasks" | "tenantElectricity" | "energyReport" | "dataManagement" | "accountAccess";

const Help = () => {
  const { user, loading } = useAuth();
  const { t } = useTranslation();
  const { tenant, refetch: refetchTenant } = useTenant();
  const { updateAvailable, checking, checkForUpdate, applyUpdate } = useUpdateCheck();
  const navigate = useNavigate();
  const [manualOpen, setManualOpen] = useState(false);
  const [selectedChapter, setSelectedChapter] = useState<ManualChapter>("gettingStarted");
  const [remoteSupportEnabled, setRemoteSupportEnabled] = useState(false);
  const [remoteSupportLoading, setRemoteSupportLoading] = useState(false);

  // Sync local state with tenant data
  useState(() => {
    if (tenant && 'remote_support_enabled' in (tenant as any)) {
      setRemoteSupportEnabled((tenant as any).remote_support_enabled ?? false);
    }
  });

  const handleToggleRemoteSupport = async (enabled: boolean) => {
    if (!tenant) return;
    setRemoteSupportLoading(true);
    const { error } = await supabase
      .from("tenants")
      .update({
        remote_support_enabled: enabled,
        remote_support_enabled_at: enabled ? new Date().toISOString() : null,
      } as any)
      .eq("id", tenant.id);
    setRemoteSupportLoading(false);
    if (error) {
      toast.error(t("help.remoteSupportError" as any));
    } else {
      setRemoteSupportEnabled(enabled);
      refetchTenant();
      toast.success(enabled ? t("help.remoteSupportEnabled" as any) : t("help.remoteSupportDisabled" as any));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">{t("common.loading")}</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  const openManualChapter = (chapter: ManualChapter) => {
    setSelectedChapter(chapter);
    setManualOpen(true);
  };

  const faqs = [
    { questionKey: "help.faq1Question", answerKey: "help.faq1Answer" },
    { questionKey: "help.faq2Question", answerKey: "help.faq2Answer" },
    { questionKey: "help.faq3Question", answerKey: "help.faq3Answer" },
    { questionKey: "help.faq4Question", answerKey: "help.faq4Answer" },
    { questionKey: "help.faq5Question", answerKey: "help.faq5Answer" },
    { questionKey: "help.faq6Question", answerKey: "help.faq6Answer" },
    { questionKey: "help.faq7Question", answerKey: "help.faq7Answer" },
    { questionKey: "help.faq8Question", answerKey: "help.faq8Answer" },
    { questionKey: "help.faq9Question", answerKey: "help.faq9Answer" },
    { questionKey: "help.faq10Question", answerKey: "help.faq10Answer" },
    { questionKey: "help.faq11Question", answerKey: "help.faq11Answer" },
    { questionKey: "help.faq12Question", answerKey: "help.faq12Answer" },
    { questionKey: "help.faq13Question", answerKey: "help.faq13Answer" },
    { questionKey: "help.faq14Question", answerKey: "help.faq14Answer" },
    { questionKey: "help.faq15Question", answerKey: "help.faq15Answer" },
    { questionKey: "help.faq16Question", answerKey: "help.faq16Answer" },
    { questionKey: "help.faq17Question", answerKey: "help.faq17Answer" },
    { questionKey: "help.faq18Question", answerKey: "help.faq18Answer" },
    { questionKey: "help.faq19Question", answerKey: "help.faq19Answer" },
    { questionKey: "help.faq20Question", answerKey: "help.faq20Answer" },
    { questionKey: "help.faq21Question", answerKey: "help.faq21Answer" },
    { questionKey: "help.faq22Question", answerKey: "help.faq22Answer" },
    { questionKey: "help.faq23Question", answerKey: "help.faq23Answer" },
    { questionKey: "help.faq24Question", answerKey: "help.faq24Answer" },
    { questionKey: "help.faq25Question", answerKey: "help.faq25Answer" },
  ];

  const changelog = [
    { version: "1.72.0", date: "2026-12-19", changes: [{ type: "feature", textKey: "help.changelog1720Feat" }] },
    { version: "1.71.0", date: "2026-12-14", changes: [{ type: "feature", textKey: "help.changelog1710Feat" }] },
    { version: "1.70.0", date: "2026-12-14", changes: [{ type: "feature", textKey: "help.changelog1700Feat" }] },
    { version: "1.69.2", date: "2026-12-11", changes: [{ type: "fix", textKey: "help.changelog1692Fix" }] },
    { version: "1.69.1", date: "2026-12-11", changes: [{ type: "fix", textKey: "help.changelog1691Fix" }] },
    { version: "1.69.0", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1690Feat" }] },
    { version: "1.68.0", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1680Feat" }] },
    { version: "1.67.0", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1670Feat" }] },
    { version: "1.66.4", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1664Feat" }] },
    { version: "1.66.3", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1663Feat" }] },
    { version: "1.66.2", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1662Feat" }] },
    { version: "1.66.1", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1661Feat" }] },
    { version: "1.66.0", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1660Feat" }] },
    { version: "1.65.1", date: "2026-12-11", changes: [{ type: "fix", textKey: "help.changelog1651Fix" }] },
    { version: "1.65.0", date: "2026-12-11", changes: [{ type: "feature", textKey: "help.changelog1650Feat" }] },
    { version: "1.64.0", date: "2026-12-10", changes: [{ type: "feature", textKey: "help.changelog1640Feat" }] },
    { version: "1.63.0", date: "2026-12-10", changes: [{ type: "feature", textKey: "help.changelog1630Feat" }] },
    { version: "1.62.1", date: "2026-12-10", changes: [{ type: "fix", textKey: "help.changelog1621Fix" }] },
    { version: "1.62.0", date: "2026-12-10", changes: [{ type: "feature", textKey: "help.changelog1620Feature" }] },
    { version: "1.61.1", date: "2026-12-10", changes: [{ type: "fix", textKey: "help.changelog1611Fix" }] },
    { version: "1.61.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1610Feature" }] },
    { version: "1.60.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1600Feature" }] },
    { version: "1.59.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1590Feature" }] },
    { version: "1.58.1", date: "2026-12-09", changes: [{ type: "fix", textKey: "help.changelog1581Fix" }] },
    { version: "1.58.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1580Feature" }, { type: "fix", textKey: "help.changelog1580Fix" }] },
    { version: "1.57.1", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1571Feature" }] },
    { version: "1.57.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1570Feature" }, { type: "fix", textKey: "help.changelog1570Fix" }] },
    { version: "1.56.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1560Feature" }, { type: "fix", textKey: "help.changelog1560Fix" }] },
    { version: "1.55.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1550Feature" }] },
    { version: "1.54.1", date: "2026-12-09", changes: [{ type: "fix", textKey: "help.changelog1541Fix" }] },
    { version: "1.54.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1540Feature" }, { type: "fix", textKey: "help.changelog1540Fix" }] },
    { version: "1.53.0", date: "2026-12-09", changes: [{ type: "feature", textKey: "help.changelog1530Feature1" }, { type: "feature", textKey: "help.changelog1530Feature2" }, { type: "fix", textKey: "help.changelog1530Fix1" }] },
    { version: "1.52.1", date: "2026-12-09", changes: [{ type: "fix", textKey: "help.changelog1521Fix1" }] },
    { version: "1.52.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1520Feature1" }] },
    { version: "1.51.1", date: "2026-12-08", changes: [{ type: "fix", textKey: "help.changelog1511Fix1" }] },
    { version: "1.51.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1510Feature1" }] },
    { version: "1.50.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1500Feature1" }] },
    { version: "1.49.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1490Feature1" }] },
    { version: "1.48.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1480Feature1" }] },
    { version: "1.47.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1470Feature1" }] },
    { version: "1.46.0", date: "2026-12-08", changes: [{ type: "feature", textKey: "help.changelog1460Feature1" }] },
    { version: "1.45.6", date: "2026-12-07", changes: [{ type: "fix", textKey: "manual.ocppStop1456" }] },
    { version: "1.45.5", date: "2026-11-27", changes: [{ type: "fix", textKey: "manual.catalogAccess1455" }] },
    { version: "1.45.4", date: "2026-11-24", changes: [{ type: "fix", textKey: "manual.packageReversal1454" }] },
    { version: "1.45.3", date: "2026-11-16", changes: [{ type: "fix", textKey: "manual.security1453" }] },
    { version: "1.45.2", date: "2026-11-16", changes: [{ type: "fix", textKey: "manual.loxoneDirect1452" }] },
    { version: "1.45.1", date: "2026-11-12", changes: [{ type: "fix", textKey: "manual.chargerDeploy1451" }] },
    { version: "1.45.0", date: "2026-11-12", changes: [{ type: "feature", textKey: "manual.fixedTerms1450" }] },
    { version: "1.44.2", date: "2026-11-12", changes: [{ type: "fix", textKey: "manual.deployAudit1442" }] },
    { version: "1.44.1", date: "2026-11-11", changes: [{ type: "fix", textKey: "manual.supportContact1441" }] },
    { version: "1.44.0", date: "2026-11-11", changes: [{ type: "feature", textKey: "manual.invoiceOptions1440" }] },
    { version: "1.43.1", date: "2026-11-10", changes: [{ type: "fix", textKey: "manual.inviteLinkLive1431" }] },
    { version: "1.43.0", date: "2026-11-07", changes: [{ type: "feature", textKey: "manual.onceTerm1430" }] },
    { version: "1.42.0", date: "2026-11-07", changes: [{ type: "feature", textKey: "manual.baseOnlyMenu1420" }] },
    { version: "1.41.0", date: "2026-11-06", changes: [{ type: "feature", textKey: "manual.inviteHandover1410" }] },
    { version: "1.40.0", date: "2026-11-06", changes: [{ type: "feature", textKey: "manual.billingHandover1400" }] },
    { version: "1.39.2", date: "2026-11-04", changes: [{ type: "fix", textKey: "manual.menuPackages1392" }] },
    { version: "1.39.0", date: "2026-11-03", changes: [{ type: "feature", textKey: "manual.pvSurplus1390" }] },
    { version: "1.38.4", date: "2026-11-03", changes: [{ type: "fix", textKey: "manual.ocppLive1384" }] },
    { version: "1.38.3", date: "2026-11-03", changes: [{ type: "fix", textKey: "manual.partner.billingModeLabel1383" }] },
    { version: "1.38.2", date: "2026-11-03", changes: [{ type: "fix", textKey: "manual.partner.invoiceBranding1382" }] },
    { version: "1.38.1", date: "2026-11-03", changes: [{ type: "fix", textKey: "manual.liveDeploy1381" }] },
    { version: "1.38.0", date: "2026-11-03", changes: [{ type: "feature", textKey: "manual.billing.corrections138" }] },
    { version: "1.37.2", date: "2026-11-03", changes: [{ type: "fix", textKey: "manual.liveDeploy1372" }] },
    { version: "1.37.1", date: "2026-11-03", changes: [{ type: "feature", textKey: "manual.vestelDlm1371" }] },
    { version: "1.37.0", date: "2026-11-03", changes: [{ type: "feature", textKey: "manual.chargerTemplates137" }] },
    { version: "1.36.0", date: "2026-11-03", changes: [{ type: "feature", textKey: "manual.tenantSetup136" }] },
    { version: "1.35.1", date: "2026-11-02", changes: [{ type: "fix", textKey: "manual.billing.partnerAvailability1351" }] },
    { version: "1.35.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.billing.discount135" }] },
    { version: "1.34.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.billing.capacity134" }] },
    { version: "1.33.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.billing.combined133" }] },
    { version: "1.32.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.billing.startDiscount132" }] },
    { version: "1.31.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.partner.settings131" }] },
    { version: "1.30.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.billing.packages130" }] },
    { version: "1.29.0", date: "2026-11-02", changes: [{ type: "feature", textKey: "manual.billing.customInvoices" }] },
    { version: "1.28.0", date: "2026-10-31", changes: [{ type: "feature", textKey: "manual.terms.tenantUnified" }] },
    { version: "1.27.4", date: "2026-10-31", changes: [{ type: "fix", textKey: "manual.billing.automaticSales" }] },
    { version: "1.21.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.tenantPackageView" }] },
    { version: "1.20.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.partnerPortalPackages" }] },
    { version: "1.19.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.invoiceFlows" }] },
    { version: "1.18.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.packageUsage" }] },
    { version: "1.17.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.packageBooking" }] },
    { version: "1.16.3", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.packageCatalog" }] },
    { version: "1.16.2", date: "2026-10-30", changes: [{ type: "fix", textKey: "manual.ev.detailItem7" }] },
    { version: "1.16.1", date: "2026-10-30", changes: [{ type: "fix", textKey: "manual.ev.ocppStates" }] },
    { version: "1.16.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.packageCatalog" }] },
    { version: "1.15.0", date: "2026-10-30", changes: [{ type: "feature", textKey: "manual.billing.licenseSales" }] },
    { version: "1.14.0", date: "2026-10-29", changes: [{ type: "feature", textKey: "help.changelog1140Feat1" }] },
    { version: "1.13.2", date: "2026-10-29", changes: [{ type: "feature", textKey: "help.changelog1132Feat1" }] },
    { version: "1.13.1", date: "2026-10-28", changes: [{ type: "fix", textKey: "help.changelog1131Fix1" }] },
    { version: "1.13.0", date: "2026-10-28", changes: [{ type: "feature", textKey: "help.changelog1130Feat1" }] },
    { version: "1.12.2", date: "2026-10-28", changes: [{ type: "fix", textKey: "help.changelog1122Fix1" }] },
    { version: "1.12.1", date: "2026-10-26", changes: [{ type: "fix", textKey: "help.changelog1121Fix1" }] },
    { version: "1.12.0", date: "2026-10-20", changes: [{ type: "feature", textKey: "help.changelog1120Feature1" }] },
    { version: "1.11.2", date: "2026-10-20", changes: [{ type: "fix", textKey: "help.changelog1112Fix1" }] },
    { version: "1.11.1", date: "2026-10-14", changes: [{ type: "fix", textKey: "help.changelog1111Fix1" }] },
    { version: "1.11.0", date: "2026-10-13", changes: [{ type: "feature", textKey: "help.changelog1110Feature1" }] },
    { version: "1.10.0", date: "2026-10-13", changes: [{ type: "feature", textKey: "help.changelog1100Feature1" }] },
    { version: "1.9.0", date: "2026-10-09", changes: [{ type: "feature", textKey: "help.changelog190Feature1" }] },
    { version: "1.8.1", date: "2026-10-09", changes: [{ type: "improvement", textKey: "help.changelog181Improvement1" }] },
    { version: "1.6.5", date: "2026-10-07", changes: [{ type: "fix", textKey: "help.changelog165Fix1" }] },
    { version: "1.6.3", date: "2026-10-06", changes: [{ type: "fix", textKey: "help.changelog163Fix1" }] },
    { version: "1.6.2", date: "2026-10-06", changes: [{ type: "fix", textKey: "help.changelog162Fix1" }] },
    {
      version: "1.6.1",
      date: "2026-10-07",
      changes: [{ type: "improvement", textKey: "help.changelog161Improvement1" }, { type: "fix", textKey: "help.changelog161Fix1" }],
    },
    {
      version: "1.6.0",
      date: "2026-10-07",
      changes: [{ type: "feature", textKey: "help.changelog160Feature1" }],
    },
    {
      version: "1.5.0",
      date: "2026-10-07",
      changes: [{ type: "feature", textKey: "help.changelog150Feature1" }],
    },
    {
      version: "1.4.2",
      date: "2026-10-07",
      changes: [{ type: "fix", textKey: "help.changelog142Fix1" }],
    },
    {
      version: "1.4.1",
      date: "2026-10-07",
      changes: [{ type: "fix", textKey: "help.changelog141Fix1" }],
    },
    {
      version: "1.4.0",
      date: "2026-10-07",
      changes: [{ type: "feature", textKey: "help.changelog140Feature1" }],
    },
    {
      version: "1.3.2",
      date: "2026-10-06",
      changes: [{ type: "fix", textKey: "help.changelog132Fix1" }],
    },
    {
      version: "1.3.1",
      date: "2026-10-05",
      changes: [{ type: "fix", textKey: "help.changelog131Fix1" }],
    },
    {
      version: "1.3.0",
      date: "2026-10-04",
      changes: [{ type: "feature", textKey: "help.changelog130Feature1" }],
    },
    {
      version: "1.2.1",
      date: "2026-10-04",
      changes: [{ type: "fix", textKey: "help.changelog121Fix1" }],
    },
    {
      version: "1.2.0",
      date: "2026-10-04",
      changes: [
        { type: "feature", textKey: "help.changelog120Feature1" },
        { type: "feature", textKey: "help.changelog120Feature2" },
        { type: "improvement", textKey: "help.changelog120Improvement1" },
      ],
    },
    {
      version: "1.1.0",
      date: "2026-10-04",
      changes: [
        { type: "feature", textKey: "help.changelog110Feature1" },
        { type: "feature", textKey: "help.changelog110Feature2" },
        { type: "feature", textKey: "help.changelog110Feature3" },
        { type: "feature", textKey: "help.changelog110Feature4" },
        { type: "improvement", textKey: "help.changelog110Improvement1" },
        { type: "improvement", textKey: "help.changelog110Improvement2" },
      ],
    },
    {
      version: "1.0.9",
      date: "2026-03-03",
      changes: [
        { type: "feature", textKey: "help.changelog109Feature1" },
        { type: "feature", textKey: "help.changelog109Feature2" },
        { type: "feature", textKey: "help.changelog109Feature3" },
        { type: "feature", textKey: "help.changelog109Feature4" },
        { type: "improvement", textKey: "help.changelog109Improvement1" },
        { type: "improvement", textKey: "help.changelog109Improvement2" },
      ],
    },
    {
      version: "1.0.8",
      date: "2026-02-20",
      changes: [
        { type: "feature", textKey: "help.changelog108Feature1" },
        { type: "feature", textKey: "help.changelog108Feature2" },
        { type: "feature", textKey: "help.changelog108Feature3" },
        { type: "improvement", textKey: "help.changelog108Improvement1" },
        { type: "improvement", textKey: "help.changelog108Improvement2" },
      ],
    },
    {
      version: "1.0.7",
      date: "2026-02-16",
      changes: [
        { type: "feature", textKey: "help.changelog107Feature1" },
        { type: "feature", textKey: "help.changelog107Feature2" },
        { type: "feature", textKey: "help.changelog107Feature3" },
        { type: "improvement", textKey: "help.changelog107Improvement1" },
        { type: "improvement", textKey: "help.changelog107Improvement2" },
      ],
    },
    {
      version: "1.0.6",
      date: "2026-02-14",
      changes: [
        { type: "feature", textKey: "help.changelog106Feature1" },
        { type: "feature", textKey: "help.changelog106Feature2" },
        { type: "feature", textKey: "help.changelog106Feature3" },
        { type: "feature", textKey: "help.changelog106Feature4" },
        { type: "improvement", textKey: "help.changelog106Improvement1" },
        { type: "improvement", textKey: "help.changelog106Improvement2" },
      ],
    },
    {
      version: "1.0.5",
      date: "2026-02-11",
      changes: [
        { type: "feature", textKey: "help.changelog105Feature1" },
        { type: "feature", textKey: "help.changelog105Feature2" },
        { type: "feature", textKey: "help.changelog105Feature3" },
        { type: "feature", textKey: "help.changelog105Feature4" },
        { type: "improvement", textKey: "help.changelog105Improvement1" },
      ],
    },
    {
      version: "1.0.4",
      date: "2026-02-09",
      changes: [
        { type: "feature", textKey: "help.changelog104Feature1" },
        { type: "feature", textKey: "help.changelog104Feature2" },
        { type: "feature", textKey: "help.changelog104Feature3" },
        { type: "feature", textKey: "help.changelog104Feature4" },
        { type: "improvement", textKey: "help.changelog104Improvement1" },
        { type: "improvement", textKey: "help.changelog104Improvement2" },
      ],
    },
    {
      version: "1.0.3",
      date: "2026-02-09",
      changes: [
        { type: "feature", textKey: "help.changelog103Feature1" },
        { type: "feature", textKey: "help.changelog103Feature2" },
        { type: "feature", textKey: "help.changelog103Feature3" },
        { type: "feature", textKey: "help.changelog103Feature4" },
        { type: "improvement", textKey: "help.changelog103Improvement1" },
        { type: "improvement", textKey: "help.changelog103Improvement2" },
      ],
    },
    {
      version: "1.0.2",
      date: "2026-02-08",
      changes: [
        { type: "feature", textKey: "help.changelog102Feature1" },
        { type: "feature", textKey: "help.changelog102Feature2" },
        { type: "feature", textKey: "help.changelog102Feature3" },
        { type: "improvement", textKey: "help.changelog102Improvement1" },
      ],
    },
    {
      version: "1.0.1",
      date: "2026-02-08",
      changes: [
        { type: "feature", textKey: "help.changelog101Feature1" },
        { type: "feature", textKey: "help.changelog101Feature2" },
        { type: "improvement", textKey: "help.changelog101Improvement1" },
      ],
    },
    {
      version: "1.0.0",
      date: "2026-02-08",
      changes: [
        { type: "feature", textKey: "help.changelog100Feature1" },
        { type: "feature", textKey: "help.changelog100Feature2" },
        { type: "feature", textKey: "help.changelog100Feature3" },
      ],
    },
  ];

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background">
      <DashboardSidebar />
      <main className="flex-1 overflow-auto">
        <header className="border-b p-4 md:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl font-display font-bold">{t("help.title")}</h1>
              <p className="text-sm text-muted-foreground mt-1">
                {t("help.subtitle")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  checkForUpdate();
                  if (!checking) {
                    setTimeout(() => {
                      if (!updateAvailable) {
                        toast.success(t("help.latestVersion" as any));
                      }
                    }, 2500);
                  }
                }}
                disabled={checking}
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${checking ? "animate-spin" : ""}`} />
                {checking ? t("help.checkingUpdate" as any) : t("help.checkForUpdate" as any)}
              </Button>
              {updateAvailable && (
                <Button size="sm" onClick={applyUpdate}>
                  <Download className="h-4 w-4 mr-2" />
                  {t("help.installUpdate" as any)}
                </Button>
              )}
              <Badge variant="outline" className="text-xs" title={formatAppVersionDetails()}>
                {t("help.version")} {formatAppVersion()}
              </Badge>
            </div>
          </div>
        </header>
        <div className="p-6 space-y-6">
          {/* Getting Started */}
          <Card className="border-primary/20 bg-primary/5">
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Rocket className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{t("onboarding.gettingStarted")}</h3>
                    <p className="text-sm text-muted-foreground">{t("onboarding.gettingStartedDesc")}</p>
                  </div>
                </div>
                <Button onClick={() => navigate("/getting-started")} className="gap-2 w-full sm:w-auto">
                  <Rocket className="h-4 w-4" />
                  {t("onboarding.gettingStarted")}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* User Manual */}
          <Card>
            <CardHeader className="px-6">
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                {t("help.userManual")}
              </CardTitle>
              <CardDescription>
                {t("help.userManualDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("gettingStarted")}
                >
                  <BookOpen className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.gettingStarted")}</p>
                    <p className="text-xs text-muted-foreground">{t("help.gettingStartedDesc")}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("locationManagement")}
                >
                  <BookOpen className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.locationManagement")}</p>
                    <p className="text-xs text-muted-foreground">{t("help.locationManagementDesc")}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("floorManagement")}
                >
                  <BookOpen className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.floorManagement" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.floorManagementDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("energyAnalysis")}
                >
                  <BookOpen className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.energyAnalysis")}</p>
                    <p className="text-xs text-muted-foreground">{t("help.energyAnalysisDesc")}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("meterManagement")}
                >
                  <Gauge className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.meterManagement" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.meterManagementDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("mobileApp")}
                >
                  <Smartphone className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.mobileApp" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.mobileAppDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("automation")}
                >
                  <Cpu className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.automationTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.automationDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("evCharging")}
                >
                  <Zap className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.evCharging" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.evChargingDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("integrations")}
                >
                  <ExternalLink className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.integrationsTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.integrationsDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("arbitrageTrading")}
                >
                  <TrendingUp className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.arbitrageTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.arbitrageDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("tasks")}
                >
                  <ClipboardList className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.tasksTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.tasksDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("tenantElectricity")}
                >
                  <Home className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.tenantElectricityTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.tenantElectricityDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("energyReport")}
                >
                  <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.energyReportTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.energyReportDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("dataManagement")}
                >
                  <Database className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.dataManagementTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.dataManagementDesc" as any)}</p>
                  </div>
                </Button>
                <Button 
                  variant="outline" 
                  className="justify-start gap-3 h-auto py-4 px-5 whitespace-normal"
                  onClick={() => openManualChapter("accountAccess")}
                >
                  <Users className="h-5 w-5 text-muted-foreground shrink-0" />
                  <div className="text-left">
                    <p className="font-medium">{t("help.accountAccessTitle" as any)}</p>
                    <p className="text-xs text-muted-foreground">{t("help.accountAccessDesc" as any)}</p>
                  </div>
                </Button>
              </div>
            </CardContent>
          </Card>

          <UserManualContent 
            open={manualOpen} 
            onOpenChange={setManualOpen} 
            chapter={selectedChapter} 
          />

          {/* FAQ */}
          <Card>
            <CardHeader className="px-6">
              <CardTitle className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5" />
                {t("help.faq")}
              </CardTitle>
              <CardDescription>
                {t("help.faqDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <Accordion type="single" collapsible className="w-full">
                {faqs.map((faq, index) => (
                  <AccordionItem key={index} value={`faq-${index}`}>
                    <AccordionTrigger className="text-left">
                      {t(faq.questionKey as any)}
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground">
                      {t(faq.answerKey as any)}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>

          {/* Remote Support */}
          <Card>
            <CardHeader className="px-6">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />
                {t("help.remoteSupport" as any)}
              </CardTitle>
              <CardDescription>
                {t("help.remoteSupportDesc" as any)}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="flex items-center justify-between p-4 rounded-lg border bg-muted/30">
                <div className="space-y-1">
                  <p className="font-medium">{t("help.remoteSupportAllow" as any)}</p>
                  <p className="text-sm text-muted-foreground">
                    {remoteSupportEnabled
                      ? t("help.remoteSupportActive" as any)
                      : t("help.remoteSupportInactive" as any)}
                  </p>
                </div>
                <Switch
                  checked={remoteSupportEnabled}
                  onCheckedChange={handleToggleRemoteSupport}
                  disabled={remoteSupportLoading}
                />
              </div>
              <RemoteSupportHistory />
            </CardContent>
          </Card>

          {/* Support Contact */}
          <Card>
            <CardHeader className="px-6">
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                {t("help.supportContact")}
              </CardTitle>
              <CardDescription>
                {t("help.supportContactDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="grid gap-4">
                <div className="flex items-start gap-4 p-4 rounded-lg border bg-muted/30">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <Mail className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">{t("help.emailSupport")}</p>
                    <a 
                      href="mailto:info@aicono.org"
                      className="text-sm text-accent hover:underline flex items-center gap-1"
                    >
                      info@aicono.org
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <p className="text-xs text-muted-foreground mt-1">{t("help.emailResponseTime")}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Version History / Changelog - Collapsible */}
          <Card>
            <CardHeader className="px-6">
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                {t("help.versionHistory")}
              </CardTitle>
              <CardDescription>
                {t("help.versionHistoryDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <Accordion type="single" collapsible className="w-full" defaultValue="version-0">
                {changelog.map((release, idx) => (
                  <AccordionItem key={release.version} value={`version-${idx}`}>
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex items-center gap-3">
                        <Badge variant={idx === 0 ? "default" : "secondary"}>
                          v{release.version}
                        </Badge>
                        <span className="text-sm text-muted-foreground">{release.date}</span>
                        {idx === 0 && (
                          <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
                            {t("help.current" as any)}
                          </Badge>
                        )}
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <ul className="space-y-2 pt-2 pl-2">
                        {release.changes.map((change, cIdx) => (
                          <li key={cIdx} className="flex items-start gap-2 text-sm">
                            <Badge 
                              variant="outline" 
                              className={
                                change.type === "feature" 
                                  ? "bg-green-500/10 text-green-600 border-green-500/20 shrink-0" 
                                  : change.type === "fix"
                                  ? "bg-blue-500/10 text-blue-600 border-blue-500/20 shrink-0"
                                  : "bg-yellow-500/10 text-yellow-600 border-yellow-500/20 shrink-0"
                              }
                            >
                              {change.type === "feature" ? t("help.changeTypeFeature") : 
                               change.type === "fix" ? t("help.changeTypeFix") : t("help.changeTypeImprovement")}
                            </Badge>
                            <span className="text-foreground/80">{t(change.textKey as any)}</span>
                          </li>
                        ))}
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
};

export default Help;
