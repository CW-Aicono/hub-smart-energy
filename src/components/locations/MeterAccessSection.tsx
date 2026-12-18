import { useState } from "react";
import { Eye, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenantUsers } from "@/hooks/useAnalysisWorkspaceShares";
import { useMeterAccess } from "@/hooks/useMeterAccess";
import { useTranslation } from "@/hooks/useTranslation";
import { berlinToday, formatGrantDate, grantStatus, validateGrantRange, type MeterVisibilityMode } from "@/lib/meterAccess";

interface MeterAccessSectionProps {
  meterId: string;
}

/** „Sichtbarkeit & Zugriff“ am Zähler – nur für Tenant-Admins und Portal-Admins eingeblendet. */
export function MeterAccessSection({ meterId }: MeterAccessSectionProps) {
  const { t } = useTranslation();
  const T = (key: string) => t(key as any);
  const { data, isLoading, isError, setMode, grant, revoke } = useMeterAccess(meterId);
  const { data: users = [] } = useTenantUsers();
  const [userId, setUserId] = useState("");
  const [validFrom, setValidFrom] = useState(berlinToday());
  const [validTo, setValidTo] = useState("");

  const userLabel = (id: string) => {
    const u = users.find((x) => x.id === id);
    return u?.contact_person || u?.email || id.slice(0, 8);
  };
  const fail = (e: unknown) => toast.error(T("meterAccess.error"), { description: e instanceof Error ? e.message : undefined });

  const changeMode = (mode: MeterVisibilityMode) =>
    setMode.mutate(mode, { onSuccess: () => toast.success(T("meterAccess.saved")), onError: fail });

  const addGrant = () => {
    const rangeError = validateGrantRange(validFrom || null, validTo || null);
    if (!userId) return toast.error(T("meterAccess.selectUser"));
    if (rangeError) return toast.error(T(rangeError));
    grant.mutate(
      { userId, validFrom: validFrom || null, validTo: validTo || null },
      { onSuccess: () => { toast.success(T("meterAccess.saved")); setUserId(""); setValidTo(""); }, onError: fail },
    );
  };

  if (isLoading) return <Skeleton className="h-24 w-full" />;
  if (isError || !data) return <p className="text-sm text-destructive">{T("meterAccess.error")}</p>;

  const available = users.filter((u) => !data.grants.some((g) => g.user_id === u.id));

  return (
    <section className="rounded-lg border p-4 space-y-4" data-testid="meter-access-section">
      <div className="flex items-center gap-2">
        <Eye className="h-4 w-4 text-primary" />
        <h4 className="font-semibold">{T("meterAccess.title")}</h4>
      </div>

      <RadioGroup
        value={data.mode}
        onValueChange={(v) => changeMode(v as MeterVisibilityMode)}
        disabled={setMode.isPending}
        className="space-y-2"
      >
        <div className="flex items-start gap-2">
          <RadioGroupItem value="all" id={`mv-all-${meterId}`} className="mt-1" />
          <div>
            <Label htmlFor={`mv-all-${meterId}`}>{T("meterAccess.modeAll")}</Label>
            <p className="text-xs text-muted-foreground">{T("meterAccess.hintAll")}</p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <RadioGroupItem value="restricted" id={`mv-restricted-${meterId}`} className="mt-1" />
          <div>
            <Label htmlFor={`mv-restricted-${meterId}`}>{T("meterAccess.modeRestricted")}</Label>
            <p className="text-xs text-muted-foreground">{T("meterAccess.hintRestricted")}</p>
          </div>
        </div>
      </RadioGroup>

      {data.mode === "restricted" && (
        <div className="space-y-3">
          {data.grants.length === 0 ? (
            <p className="text-sm text-muted-foreground">{T("meterAccess.empty")}</p>
          ) : (
            <ul className="space-y-2">
              {data.grants.map((g) => {
                const status = grantStatus(g);
                return (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{userLabel(g.user_id)}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatGrantDate(g.valid_from) ?? T("meterAccess.fromStart")} – {formatGrantDate(g.valid_to) ?? T("meterAccess.validToOpen")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={status === "active" ? "default" : "secondary"}>{T(`meterAccess.status.${status}`)}</Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={T("meterAccess.remove")}
                        disabled={revoke.isPending}
                        onClick={() => revoke.mutate(g.user_id, { onSuccess: () => toast.success(T("meterAccess.saved")), onError: fail })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto_auto] gap-2 items-end">
            <div>
              <Label>{T("meterAccess.user")}</Label>
              <Select value={userId} onValueChange={setUserId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder={T("meterAccess.selectUser")} /></SelectTrigger>
                <SelectContent>
                  {available.map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.contact_person || u.email || u.id.slice(0, 8)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor={`mv-from-${meterId}`}>{T("meterAccess.validFrom")}</Label>
              <Input id={`mv-from-${meterId}`} type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label htmlFor={`mv-to-${meterId}`}>{T("meterAccess.validTo")}</Label>
              <Input id={`mv-to-${meterId}`} type="date" value={validTo} onChange={(e) => setValidTo(e.target.value)} className="mt-1" />
            </div>
            <Button type="button" onClick={addGrant} disabled={grant.isPending}>
              <UserPlus className="h-4 w-4 mr-2" />
              {T("meterAccess.add")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{T("meterAccess.rangeHint")}</p>
        </div>
      )}
    </section>
  );
}
