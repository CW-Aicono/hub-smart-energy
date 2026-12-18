import { Fragment, type ReactNode, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChevronDown } from "lucide-react";
import { ELMI_READ_REGISTERS, ELMI_WRITE_REGISTERS, elmiRegisterFormat } from "@/lib/elmiRegisters";

interface Sensor { id: string; name: string; room?: string; value?: string; unit?: string; rawValue?: number | null }

interface Props {
  bindings: Record<string, string | undefined> | null | undefined;
  onBind: (key: string, sensorId: string | undefined) => void;
  sensors: Sensor[];
  canEdit: boolean;
  /** Zuordnen geht erst mit gewähltem Miniserver. */
  canBind: boolean;
  /** Einheit der Ladeleistung A/B, wenn der Miniserver keine liefert. */
  powerUnit?: string | null;
  /** Gruppen, die nicht angezeigt werden (Station ohne Speicher: Batterie, Wechselrichter). */
  hiddenGroups?: string[];
  /** Eingabe für den Sollwert von Hand in der Zeile von Register 1200. */
  setPowerControl?: ReactNode;
  setPowerValue: string;
  heartbeatOn: boolean;
}

const NONE = "__none__";
const num = (v: unknown, digits = 1) => Number(v ?? 0).toLocaleString("de-DE", { maximumFractionDigits: digits });

/** Modbus-Registertabelle der ELMI, je Obergruppe auf- und zuklappbar; alle Gruppen starten eingeklappt. */
export default function ElmiRegisterTable({ bindings, onBind, sensors, canEdit, canBind, powerUnit, hiddenGroups = [], setPowerControl, setPowerValue, heartbeatOn }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const [openRegisterGroups, setOpenRegisterGroups] = useState<Set<string>>(() => new Set());
  const toggleRegisterGroup = (group: string) => {
    setOpenRegisterGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };
  const sensorById = new Map(sensors.map((s) => [s.id, s]));
  const rows = ELMI_READ_REGISTERS.filter((r) => !hiddenGroups.includes(r.group));

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("elmiCtl.colRegister")}</TableHead>
            <TableHead>{t("elmiCtl.colName")}</TableHead>
            <TableHead>{t("elmiCtl.colFormat")}</TableHead>
            <TableHead>{t("elmiCtl.colAccess")}</TableHead>
            <TableHead>{t("elmiCtl.colSource")}</TableHead>
            <TableHead className="text-right">{t("elmiCtl.colValue")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => {
            const bound = bindings?.[r.key] ?? "";
            const s = bound ? sensorById.get(bound) : undefined;
            const newGroup = i === 0 || rows[i - 1].group !== r.group;
            const groupOpen = openRegisterGroups.has(r.group);
            return (
              <Fragment key={r.address}>
                {newGroup && (
                  <TableRow className="bg-muted/40 hover:bg-muted/40" data-register-group={r.group}>
                    <TableCell colSpan={6} className="p-0">
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-9 w-full justify-between rounded-none px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                        onClick={() => toggleRegisterGroup(r.group)}
                        aria-expanded={groupOpen}
                        aria-label={`${t(`elmiCtl.grp.${r.group}`)}: ${t(groupOpen ? "elmiCtl.collapseGroup" : "elmiCtl.expandGroup")}`}
                      >
                        {t(`elmiCtl.grp.${r.group}`)}
                        <ChevronDown className={`h-4 w-4 transition-transform ${groupOpen ? "rotate-180" : ""}`} />
                      </Button>
                    </TableCell>
                  </TableRow>
                )}
                {groupOpen && <TableRow>
                  <TableCell className="font-mono">{r.address}</TableCell>
                  <TableCell>{t(`elmiCtl.reg.${r.key}`)}{r.values && <p className="text-xs text-muted-foreground">{r.values}</p>}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{elmiRegisterFormat(r)}</TableCell>
                  <TableCell>{t("elmiCtl.read")}</TableCell>
                  <TableCell className="min-w-48">
                    <Select value={bound || NONE} disabled={!canEdit || !canBind}
                      onValueChange={(v) => onBind(r.key, v === NONE ? undefined : v)}>
                      <SelectTrigger aria-label={`${t("elmiCtl.colSource")} ${r.address}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>{t("elmiCtl.notAssigned")}</SelectItem>
                        {sensors.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}{x.room ? ` · ${x.room}` : ""}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {s ? `${s.rawValue != null ? num(s.rawValue, 2) : s.value} ${s.unit || ((r.key === "cp_a_power_w" || r.key === "cp_b_power_w") ? powerUnit ?? "" : "")}`.trim() : "–"}
                  </TableCell>
                </TableRow>}
              </Fragment>
            );
          })}
          <TableRow className="bg-muted/40 hover:bg-muted/40" data-register-group="write">
            <TableCell colSpan={6} className="p-0">
              <Button
                type="button"
                variant="ghost"
                className="h-9 w-full justify-between rounded-none px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                onClick={() => toggleRegisterGroup("write")}
                aria-expanded={openRegisterGroups.has("write")}
                aria-label={`${t("elmiCtl.grp.write")}: ${t(openRegisterGroups.has("write") ? "elmiCtl.collapseGroup" : "elmiCtl.expandGroup")}`}
              >
                {t("elmiCtl.grp.write")}
                <ChevronDown className={`h-4 w-4 transition-transform ${openRegisterGroups.has("write") ? "rotate-180" : ""}`} />
              </Button>
            </TableCell>
          </TableRow>
          {openRegisterGroups.has("write") && <>
            <TableRow>
              <TableCell className="font-mono">{ELMI_WRITE_REGISTERS.set_power}</TableCell>
              <TableCell>{t("elmiCtl.reg.set_power")}</TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">S32 · ×0,1 · W</TableCell>
              <TableCell>{t("elmiCtl.write")}</TableCell>
              <TableCell>
                {setPowerControl ?? "–"}
              </TableCell>
              <TableCell className="text-right font-medium">{setPowerValue}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-mono">{ELMI_WRITE_REGISTERS.heartbeat}</TableCell>
              <TableCell>{t("elmiCtl.reg.heartbeat")}</TableCell>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">U32</TableCell>
              <TableCell>{t("elmiCtl.write")}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{t("elmiCtl.hbBySwitch")}</TableCell>
              <TableCell className="text-right font-medium">{heartbeatOn ? t("elmiCtl.hbStateOn") : t("elmiCtl.hbStateOff")}</TableCell>
            </TableRow>
          </>}
        </TableBody>
      </Table>
    </div>
  );
}
