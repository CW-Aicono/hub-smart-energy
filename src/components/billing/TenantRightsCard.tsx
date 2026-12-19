import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "@/hooks/useTranslation";
import { ALL_MODULES, useTenantModules } from "@/hooks/useTenantModules";
import { usePackageBilling } from "@/components/billing/PackageBillingSwitch";
import { buildRightsRows, grantBillingNotice, type ModuleSource, type RightsRow } from "@/lib/tenantModuleRights";
const db = supabase as any;
const fmt = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("de-DE");

/**
 * Reine Anzeige „Rechte aus Paketen“: je Modul die Quelle der Sichtbarkeit.
 * Die Einzelfreischaltung (Schalter mit Pflicht-Begründung) erscheint nur mit `canGrant`;
 * der Server prüft die Berechtigung unabhängig davon.
 */
export function TenantRightsCard({ tenantId, canGrant }: { tenantId: string; canGrant: boolean }) {
  const { t } = useTranslation(); const T = (k: string) => t(`rights.${k}` as any);
  const { setIndividualGrant } = useTenantModules(tenantId);
  const { data: billing } = usePackageBilling(tenantId);
  const [pending, setPending] = useState<{ row: RightsRow; grant: boolean } | null>(null);
  const [reason, setReason] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["tenant-module-sources", tenantId],
    queryFn: async () => {
      const [src, pkgs, units, flags] = await Promise.all([
        db.rpc("tenant_module_sources", { p_tenant: tenantId }),
        db.from("pricing_packages").select("code,name"),
        db.from("pricing_unit_prices").select("code,name"),
        db.from("module_catalog_flags").select("module_code,visibility"),
      ]);
      if (src.error) throw src.error;
      return {
        sources: (src.data ?? []) as ModuleSource[],
        packages: Object.fromEntries((pkgs.data ?? []).map((p: any) => [p.code, p.name])) as Record<string, string>,
        units: Object.fromEntries((units.data ?? []).map((u: any) => [u.code, u.name])) as Record<string, string>,
        flags: Object.fromEntries((flags.data ?? []).map((f: any) => [f.module_code, f.visibility])) as Record<string, string>,
      };
    },
  });

  const rows = useMemo(() => data ? buildRightsRows(ALL_MODULES, data.sources, data.flags, canGrant) : [], [data, canGrant]);
  const legacy = billing ? !billing.package_billing : false;
  const sourceLabel = (s: ModuleSource) => {
    if (s.kind === "base") return T("base");
    if (s.kind === "grant") return T("grant");
    if (s.kind === "unit") return `${T("unit")}: ${data?.units[s.ref ?? ""] ?? s.ref}`;
    return `${T("package")}: ${data?.packages[s.ref ?? ""] ?? s.ref}`;
  };
  const save = () => {
    if (!pending) return;
    setIndividualGrant.mutate({ moduleCode: pending.row.code, grant: pending.grant, reason: reason.trim() }, {
      onSuccess: () => { toast.success(T("saved")); setPending(null); setReason(""); },
    });
  };
  const notice = pending ? grantBillingNotice(legacy, pending.grant) : "packageNote";

  return <Card data-testid="tenant-rights-card">
    <CardHeader>
      <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" />{T("title")}</CardTitle>
      <CardDescription>{T("desc")}</CardDescription>
    </CardHeader>
    <CardContent>
      {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : error ? <p className="text-sm text-destructive">{T("error")}: {(error as Error).message}</p> : (
        <Table>
          <TableHeader><TableRow>
            <TableHead>{T("module")}</TableHead><TableHead>{T("status")}</TableHead><TableHead>{T("source")}</TableHead>
            <TableHead>{T("validUntil")}</TableHead>{canGrant && <TableHead className="text-right">{T("grant")}</TableHead>}
          </TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => <TableRow key={r.code} data-testid={`rights-row-${r.code}`} className={r.visible ? "" : "text-muted-foreground"}>
              <TableCell className="font-medium">{r.label}</TableCell>
              <TableCell><Badge variant={r.visible ? "default" : "secondary"}>{r.visible ? T("visible") : T("hidden")}</Badge></TableCell>
              <TableCell><div className="flex flex-wrap gap-1">
                {r.sources.map((s, i) => <Badge key={i} variant="outline">{sourceLabel(s)}</Badge>)}
                {r.beta && <Badge variant="secondary">{T("beta")}</Badge>}
                {r.sources.length === 0 && r.expired.map((s, i) => <span key={i} className="text-xs">{sourceLabel(s)} – {T("expired").replace("{date}", s.ended_on ? fmt(s.ended_on) : "")}</span>)}
                {r.sources.length === 0 && r.expired.length === 0 && "–"}
              </div></TableCell>
              <TableCell>{r.validUntil ? fmt(r.validUntil) : "–"}</TableCell>
              {canGrant && <TableCell className="text-right">{r.base ? "–" : (
                <Switch checked={r.grant} aria-label={`${T("grant")}: ${r.label}`} onCheckedChange={(v) => { setReason(""); setPending({ row: r, grant: v }); }} />
              )}</TableCell>}
            </TableRow>)}
            {rows.length === 0 && <TableRow><TableCell colSpan={canGrant ? 5 : 4} className="text-center text-muted-foreground py-6">{T("empty")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      )}
    </CardContent>
    <Dialog open={!!pending} onOpenChange={(o) => { if (!o) setPending(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{pending?.grant ? T("grantTitleOn") : T("grantTitleOff")}: {pending?.row.label}</DialogTitle>
          <DialogDescription>{T("reasonHint")}</DialogDescription>
        </DialogHeader>
        <p role="alert" data-testid="grant-billing-notice" className={notice === "packageNote" ? "text-sm text-muted-foreground" : "rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm font-medium"}>{T(notice)}</p>
        <div className="space-y-1">
          <Label htmlFor="grant-reason">{T("reason")}</Label>
          <Textarea id="grant-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPending(null)}>{T("cancel")}</Button>
          <Button disabled={reason.trim().length < 5 || setIndividualGrant.isPending} onClick={save}>
            {setIndividualGrant.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}{T("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </Card>;
}
