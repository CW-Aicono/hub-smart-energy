import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Gauge } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  ocppStaticLimitErrors, parseOcppStaticLimit, SINGLE_LIMIT_SOURCES, SINGLE_PROFILE_SOURCE, staticOcppLimitKw, type OcppStaticLimit, type SingleLimitSource,
} from "../../../supabase/functions/_shared/singleProfileLimit";

interface Props {
  chargePoint: { id: string; ocpp_static_limit?: unknown; ws_connected?: boolean | null };
  canEdit: boolean;
}

const kw = (v: number) => `${v.toLocaleString("de-DE", { maximumFractionDigits: 1 })} kW`;
const parseNum = (v: string): number | null => {
  const n = Number(v.replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) ? null : n;
};

/**
 * ELMI „Nur OCPP an AICONO“: statische Grenze (Absicherung − Reserve) und das eine gemeinsame OCPP-Profil,
 * in dem alle Grenzen zusammenlaufen (Leistungsbegrenzung, statische Grenze, Lastmanagement, § 14a; der kleinste Wert gilt).
 */
export default function OcppStaticLimitCard({ chargePoint: cp, canEdit }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any) as string;
  const queryClient = useQueryClient();
  const stored = parseOcppStaticLimit(cp.ocpp_static_limit);
  const [enabled, setEnabled] = useState(stored.enabled);
  const [fuse, setFuse] = useState(stored.fuse_a === null ? "" : String(stored.fuse_a).replace(".", ","));
  const [reserve, setReserve] = useState(stored.reserve_kw === null ? "" : String(stored.reserve_kw).replace(".", ","));
  const [saving, setSaving] = useState(false);
  const storedKey = JSON.stringify(stored);
  useEffect(() => {
    setEnabled(stored.enabled);
    setFuse(stored.fuse_a === null ? "" : String(stored.fuse_a).replace(".", ","));
    setReserve(stored.reserve_kw === null ? "" : String(stored.reserve_kw).replace(".", ","));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedKey]);

  const draft: OcppStaticLimit = { enabled, fuse_a: parseNum(fuse), reserve_kw: parseNum(reserve) };
  const errors = ocppStaticLimitErrors(draft);
  const limitKw = errors.length ? null : staticOcppLimitKw(draft);
  const dirty = JSON.stringify(draft) !== storedKey;

  const { data: profile } = useQuery({
    queryKey: ["charge-point-single-profile", cp.id],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("charge_point_active_profile")
        .select("current_limit_w, applied_at, metadata").eq("charge_point_id", cp.id).eq("source", SINGLE_PROFILE_SOURCE).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const meta = (profile?.metadata ?? {}) as { by?: SingleLimitSource; parts?: Partial<Record<SingleLimitSource, number>> };

  const save = async () => {
    if (errors.length) return;
    setSaving(true);
    const { data, error } = await supabase.functions.invoke("station-ocpp-control", {
      body: { action: "save_static_limit", chargePointId: cp.id, enabled: draft.enabled, fuseA: draft.fuse_a, reserveKw: draft.reserve_kw },
    });
    setSaving(false);
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    queryClient.invalidateQueries({ queryKey: ["charge-point-single-profile", cp.id] });
    if (error || !data?.ok) { toast({ title: t("stLimit.saveFailed"), variant: "destructive" }); return; }
    const action = data?.profile?.action as string | undefined;
    toast({ title: t("stLimit.saved"), description: action ? t(`stLimit.result.${action}`) : undefined });
  };

  return (
    <Card data-testid="ocpp-static-limit-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Gauge className="h-5 w-5" />{t("stLimit.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">{t("stLimit.intro")}</p>

        <div className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="st-limit-enabled" className="font-medium">{t("stLimit.static")}</Label>
              <p className="text-xs text-muted-foreground">{t("stLimit.staticHint")}</p>
            </div>
            <Switch id="st-limit-enabled" checked={enabled} onCheckedChange={setEnabled} disabled={!canEdit} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="st-limit-fuse">{t("stLimit.fuse")}</Label>
              <Input id="st-limit-fuse" inputMode="decimal" value={fuse} onChange={(e) => setFuse(e.target.value)} disabled={!canEdit} placeholder="63" />
            </div>
            <div>
              <Label htmlFor="st-limit-reserve">{t("stLimit.reserve")}</Label>
              <Input id="st-limit-reserve" inputMode="decimal" value={reserve} onChange={(e) => setReserve(e.target.value)} disabled={!canEdit} placeholder="0" />
            </div>
          </div>
          {errors.length > 0
            ? <ul className="list-disc pl-5 text-xs text-destructive">{errors.map((e) => <li key={e}>{t(`stLimit.err.${e}`)}</li>)}</ul>
            : <p className="text-sm" data-testid="ocpp-static-limit-value">{limitKw === null ? t("stLimit.off") : `${t("stLimit.value")}: ${kw(limitKw)}`}</p>}
          {canEdit && <Button size="sm" onClick={save} disabled={saving || !dirty || errors.length > 0}>{t("common.save")}</Button>}
        </div>

        <div className="space-y-2 rounded-lg border p-4" data-testid="ocpp-single-profile">
          <p className="font-medium text-sm">{t("stLimit.profileTitle")}</p>
          {profile?.current_limit_w != null ? (
            <>
              <p className="text-sm">
                {kw(Number(profile.current_limit_w) / 1000)}
                {meta.by && <span className="text-muted-foreground"> · {t("stLimit.by")}: {t(`stLimit.src.${meta.by}`)}</span>}
                {profile.applied_at && <span className="text-muted-foreground"> · {format(new Date(profile.applied_at), "dd.MM.yyyy HH:mm")}</span>}
              </p>
              {meta.parts && (
                <ul className="text-xs text-muted-foreground">
                  {SINGLE_LIMIT_SOURCES.filter((s) => meta.parts?.[s] != null).map((s) => <li key={s}>{t(`stLimit.src.${s}`)}: {kw(meta.parts![s]!)}</li>)}
                </ul>
              )}
            </>
          ) : <p className="text-sm text-muted-foreground">{t("stLimit.profileNone")}</p>}
          {cp.ws_connected === false && <p className="text-xs text-muted-foreground">{t("stLimit.offline")}</p>}
          <p className="text-xs text-muted-foreground">{t("stLimit.profileNote")}</p>
        </div>
      </CardContent>
    </Card>
  );
}
