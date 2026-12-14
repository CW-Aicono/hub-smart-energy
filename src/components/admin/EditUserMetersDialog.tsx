import { useEffect, useMemo, useState } from "react";
import { Gauge } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocations } from "@/hooks/useLocations";
import { useTranslation } from "@/hooks/useTranslation";
import { useUserMeterAccess } from "@/hooks/useUserMeterAccess";
import {
  berlinToday,
  buildMeterAccessChanges,
  checkedDraft,
  formatGrantDate,
  grantStatus,
  initialGrantDraft,
  invalidGrantDrafts,
  locationSelection,
  setLocationChecked,
  type GrantDraftMap,
  type UserMeterRow,
} from "@/lib/meterAccess";
import { cn } from "@/lib/utils";

interface EditUserMetersDialogProps {
  userId: string | null;
  userName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Zähler-Freigaben eines Benutzers, gruppiert nach Standort. Gespeichert wird alles in einem Schritt. */
export function EditUserMetersDialog({ userId, userName, open, onOpenChange }: EditUserMetersDialogProps) {
  const { t } = useTranslation();
  const T = (key: string) => t(key as any);
  const { locations } = useLocations();
  const { data: rows, isLoading, isError, save } = useUserMeterAccess(userId, open);
  const [draft, setDraft] = useState<GrantDraftMap>({});
  const today = berlinToday();

  useEffect(() => {
    if (rows) setDraft(initialGrantDraft(rows));
  }, [rows]);

  const groups = useMemo(() => {
    const byLocation = new Map<string | null, UserMeterRow[]>();
    for (const row of rows ?? []) {
      const key = row.locationId && locations.some((l) => l.id === row.locationId) ? row.locationId : null;
      byLocation.set(key, [...(byLocation.get(key) ?? []), { ...row, locationId: key }]);
    }
    return Array.from(byLocation.entries())
      .map(([id, meters]) => ({ id, name: id ? locations.find((l) => l.id === id)!.name : T("userMeters.noLocation"), meters }))
      .sort((a, b) => (a.id === null ? 1 : b.id === null ? -1 : a.name.localeCompare(b.name, "de")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, locations]);

  const groupedRows = useMemo(() => groups.flatMap((g) => g.meters), [groups]);
  const changes = useMemo(() => buildMeterAccessChanges(groupedRows, draft), [groupedRows, draft]);
  const invalid = useMemo(() => invalidGrantDrafts(draft), [draft]);
  const hasRestricted = groupedRows.some((r) => r.mode === "restricted");

  const update = (meterId: string, patch: Partial<GrantDraftMap[string]>) =>
    setDraft((d) => ({ ...d, [meterId]: { ...(d[meterId] ?? { checked: false, validFrom: "", validTo: "" }), ...patch } }));

  const toggle = (row: UserMeterRow, checked: boolean) =>
    setDraft((d) => ({ ...d, [row.meterId]: checked ? checkedDraft(row, today) : { ...(d[row.meterId] ?? { validFrom: "", validTo: "" }), checked: false } }));

  const handleSave = () => {
    if (invalid.length > 0) return toast.error(T("meterAccess.rangeError"));
    save.mutate(changes, {
      onSuccess: () => {
        toast.success(T("userMeters.saved"));
        onOpenChange(false);
      },
      onError: (e) => toast.error(T("userMeters.errorSave"), { description: e instanceof Error ? e.message : undefined }),
    });
  };

  const contractText = (row: UserMeterRow) =>
    T("userMeters.contractRange")
      .replace("{from}", formatGrantDate(row.contract!.move_in_date) ?? "–")
      .replace("{to}", formatGrantDate(row.contract!.move_out_date) ?? T("userMeters.contractOpen"));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="user-meters-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Gauge className="h-5 w-5" />
            {T("userMeters.title")}
          </DialogTitle>
          <DialogDescription>{T("userMeters.description").replace("{name}", userName)}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : isError || !rows ? (
          <p className="text-sm text-destructive">{T("meterAccess.error")}</p>
        ) : groupedRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{T("userMeters.noMeters")}</p>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto space-y-5 pr-2">
            {!hasRestricted && <p className="text-sm text-muted-foreground">{T("userMeters.noRestricted")}</p>}
            {groups.map((group) => {
              const selection = locationSelection(groupedRows, draft, group.id);
              const groupKey = group.id ?? "none";
              return (
                <section key={groupKey} className="space-y-2" aria-label={group.name}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-1">
                    <h4 className="font-semibold text-sm">{group.name}</h4>
                    {selection !== "na" && (
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`um-loc-${groupKey}`}
                          checked={selection === "all"}
                          onCheckedChange={(v) => setDraft((d) => setLocationChecked(groupedRows, d, group.id, v === true, today))}
                        />
                        <Label htmlFor={`um-loc-${groupKey}`} className="text-xs font-normal cursor-pointer">
                          {T("userMeters.allOfLocation")}
                        </Label>
                      </div>
                    )}
                  </div>
                  <ul className="space-y-2">
                    {group.meters.map((row) => {
                      if (row.mode === "all") {
                        return (
                          <li key={row.meterId} data-testid={`user-meter-row-${row.meterId}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2 text-sm opacity-60">
                            <div className="flex items-center gap-3 min-w-0">
                              <Checkbox checked disabled aria-label={row.name} />
                              <span className="truncate">{row.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground">{T("userMeters.pathAllHint")}</span>
                              <Badge variant="outline">{T("userMeters.pathAll")}</Badge>
                            </div>
                          </li>
                        );
                      }
                      const d = draft[row.meterId] ?? { checked: false, validFrom: "", validTo: "" };
                      const stored = row.grant ? grantStatus(row.grant, today) : null;
                      const expired = stored === "expired" && d.checked && d.validTo === (row.grant?.valid_to ?? "");
                      const rangeInvalid = invalid.includes(row.meterId);
                      return (
                        <li
                          key={row.meterId}
                          data-testid={`user-meter-row-${row.meterId}`}
                          className={cn("rounded-md border px-3 py-2 text-sm space-y-2", expired && "bg-muted/40 text-muted-foreground")}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <Checkbox id={`um-${row.meterId}`} checked={d.checked} onCheckedChange={(v) => toggle(row, v === true)} />
                              <Label htmlFor={`um-${row.meterId}`} className="truncate font-normal cursor-pointer">{row.name}</Label>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {expired && (
                                <Badge variant="secondary">{T("userMeters.expiredOn").replace("{date}", formatGrantDate(row.grant!.valid_to) ?? "")}</Badge>
                              )}
                              {!expired && d.checked && d.validFrom > today && (
                                <Badge variant="secondary">{T("userMeters.upcoming").replace("{date}", formatGrantDate(d.validFrom) ?? "")}</Badge>
                              )}
                              {d.checked && <Badge variant={expired ? "outline" : "default"}>{T("userMeters.pathGrant")}</Badge>}
                              {row.contract && <Badge variant="outline">{T("userMeters.pathContract")}</Badge>}
                            </div>
                          </div>
                          {row.contract && <p className="text-xs text-muted-foreground pl-7">{contractText(row)}</p>}
                          {d.checked && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-7">
                              <div>
                                <Label htmlFor={`um-from-${row.meterId}`} className="text-xs">{T("meterAccess.validFrom")}</Label>
                                <Input
                                  id={`um-from-${row.meterId}`}
                                  type="date"
                                  value={d.validFrom}
                                  onChange={(e) => update(row.meterId, { validFrom: e.target.value })}
                                  className="mt-1 h-8"
                                />
                              </div>
                              <div>
                                <Label htmlFor={`um-to-${row.meterId}`} className="text-xs">{T("meterAccess.validTo")}</Label>
                                <Input
                                  id={`um-to-${row.meterId}`}
                                  type="date"
                                  value={d.validTo}
                                  onChange={(e) => update(row.meterId, { validTo: e.target.value })}
                                  className={cn("mt-1 h-8", rangeInvalid && "border-destructive")}
                                  aria-invalid={rangeInvalid}
                                />
                              </div>
                              {rangeInvalid && <p className="text-xs text-destructive sm:col-span-2">{T("meterAccess.rangeError")}</p>}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            <p className="text-xs text-muted-foreground">{T("userMeters.hint")}</p>
          </div>
        )}

        <DialogFooter className="items-center gap-2">
          {changes.length > 0 && (
            <span className="text-xs text-muted-foreground mr-auto">{T("userMeters.changes").replace("{count}", String(changes.length))}</span>
          )}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{T("common.cancel")}</Button>
          <Button type="button" onClick={handleSave} disabled={changes.length === 0 || invalid.length > 0 || save.isPending}>
            {T("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default EditUserMetersDialog;
