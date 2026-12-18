import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/hooks/useTenant";
import { useCustomRoles } from "@/hooks/useCustomRoles";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UserCheck, UserX, Shield, User, Mail, Clock, Send, Trash2, CalendarClock, CheckCircle, MapPin, KeyRound, Gauge } from "lucide-react";
import { SetTempPasswordDialog } from "./SetTempPasswordDialog";
import { RowActions } from "@/components/ui/row-actions";
import { useToast } from "@/hooks/use-toast";
import EditUserDialog from "./EditUserDialog";
import EditUserLocationsDialog from "./EditUserLocationsDialog";
import DeleteUserDialog from "./DeleteUserDialog";
import { EditUserMetersDialog } from "./EditUserMetersDialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMeterAccessSummary } from "@/hooks/useUserMeterAccess";
import { format } from "date-fns";
import { de } from "date-fns/locale";

interface UserWithRole {
  id: string;
  user_id: string;
  email: string | null;
  company_name: string | null;
  contact_person: string | null;
  is_blocked: boolean;
  role: "admin" | "user";
  custom_role_id: string | null;
  created_at: string;
  status: "active" | "invited";
  expires_at?: string;
  invitation_id?: string;
}

const UserManagement = () => {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const { tenant } = useTenant();
  const { roles: customRoles } = useCustomRoles();
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [tempPwTarget, setTempPwTarget] = useState<{ userId?: string; email?: string | null; label?: string | null } | null>(null);
  const [metersTarget, setMetersTarget] = useState<{ userId: string; name: string } | null>(null);
  const { data: meterGrants } = useMeterAccessSummary();
  const { toast } = useToast();
  const T = (key: string) => t(key as any);

  const adminCount = users.filter((u) => u.role === "admin").length;

  const fetchUsers = async () => {
    setLoading(true);
    
    // Fetch profiles with email – filter by tenant_id for explicit tenant isolation
    const { data: profiles, error: profilesError } = await supabase
      .from("profiles")
      .select("*")
      .eq("tenant_id", tenant?.id);

    if (profilesError) {
      console.error("Error fetching profiles:", profilesError);
      setLoading(false);
      return;
    }

    // Fetch roles
    const { data: roles, error: rolesError } = await supabase
      .from("user_roles")
      .select("*");

    if (rolesError) {
      console.error("Error fetching roles:", rolesError);
    }

    // Fetch pending invitations – explicitly filter by tenant_id for defense-in-depth
    const { data: invitations, error: invitationsError } = await supabase
      .from("user_invitations")
      .select("*")
      .eq("tenant_id", tenant?.id)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString());

    if (invitationsError) {
      console.error("Error fetching invitations:", invitationsError);
    }

    // Einladungen ausblenden, deren Person bereits aktiv registriert ist.
    const registeredEmails = new Set(
      (profiles || []).map((p: any) => String(p.email || "").toLowerCase())
    );
    const openInvitations = (invitations || []).filter(
      (i: any) => !registeredEmails.has(String(i.email || "").toLowerCase())
    );

    // Combine registered users
    // Technische Support-User (Remote-Support-Impersonation) ausblenden.
    // Diese haben immer eine @aicono.internal E-Mail und sollen für Tenants
    // nicht sichtbar sein.
    const visibleProfiles = (profiles || []).filter(
      (p: any) => !(typeof p.email === "string" && p.email.endsWith("@aicono.internal"))
    );

    const registeredUsers: UserWithRole[] = visibleProfiles.map((profile: any) => {
      const userRole = roles?.find((r: any) => r.user_id === profile.user_id);
      return {
        id: profile.id,
        user_id: profile.user_id,
        email: profile.email,
        company_name: profile.company_name,
        contact_person: profile.contact_person,
        is_blocked: profile.is_blocked,
        role: (userRole?.role as "admin" | "user") ?? "user",
        custom_role_id: profile.custom_role_id ?? null,
        created_at: profile.created_at,
        status: "active" as const,
      };
    });

    // Add pending invitations
    const pendingInvitations: UserWithRole[] = openInvitations.map((inv: any) => ({
      id: inv.id,
      user_id: inv.id,
      email: inv.email,
      company_name: null,
      contact_person: null,
      is_blocked: false,
      role: inv.role as "admin" | "user",
      custom_role_id: null,
      created_at: inv.created_at,
      status: "invited" as const,
      expires_at: inv.expires_at,
      invitation_id: inv.id,
    }));

    setUsers([...registeredUsers, ...pendingInvitations]);
    setLoading(false);
  };

  useEffect(() => {
    if (tenant?.id) {
      fetchUsers();
    }
  }, [tenant?.id]);

  const isLastAdminSelf = (userId: string, role: string) => {
    return role === "admin" && adminCount <= 1 && currentUser?.id === userId;
  };

  const toggleBlockUser = async (userId: string, currentlyBlocked: boolean) => {
    // Prevent last admin from blocking themselves
    const user = users.find(u => u.user_id === userId);
    if (user && isLastAdminSelf(userId, user.role) && !currentlyBlocked) {
      toast({
        title: t("common.error"),
        description: t("users.cannotBlockLastAdmin"),
        variant: "destructive",
      });
      return;
    }

    const { error } = await supabase
      .from("profiles")
      .update({ is_blocked: !currentlyBlocked })
      .eq("user_id", userId);

    if (error) {
      toast({
        title: t("common.error"),
        description: t("users.userUpdateError"),
        variant: "destructive",
      });
    } else {
      toast({
        title: currentlyBlocked ? t("users.userUnblocked") : t("users.userBlocked"),
        description: currentlyBlocked ? t("users.userUnblocked") : t("users.userBlocked"),
      });
      fetchUsers();
    }
  };

  const updateUserRole = async (userId: string, value: string) => {
    // "admin" means system admin role; anything else is a custom_role_id
    const isAdmin = value === "admin";
    const currentUser = users.find(u => u.user_id === userId);

    // Prevent last admin from losing admin
    if (!isAdmin && currentUser?.role === "admin" && adminCount <= 1) {
      toast({
        title: t("common.error"),
        description: t("users.cannotDemoteLastAdmin"),
        variant: "destructive",
      });
      return;
    }

    const newSystemRole = isAdmin ? "admin" : "user";
    const newCustomRoleId = isAdmin ? null : value;

    // Update system role
    const { error: roleError } = await supabase
      .from("user_roles")
      .update({ role: newSystemRole })
      .eq("user_id", userId);

    // Update custom_role_id on profile
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ custom_role_id: newCustomRoleId } as any)
      .eq("user_id", userId);

    if (roleError || profileError) {
      toast({
        title: t("common.error"),
        description: t("users.roleUpdateError"),
        variant: "destructive",
      });
    } else {
      toast({
        title: t("users.roleUpdated"),
        description: t("users.roleUpdated"),
      });
      fetchUsers();
    }
  };

  const revokeInvitation = async (invitationId: string) => {
    const { error } = await supabase
      .from("user_invitations")
      .delete()
      .eq("id", invitationId);

    if (error) {
      toast({
        title: t("common.error"),
        description: t("users.invitationRevokeError"),
        variant: "destructive",
      });
    } else {
      toast({
        title: t("users.invitationRevoked"),
        description: t("users.invitationRevokedDescription"),
      });
      fetchUsers();
    }
  };

  const resendInvitation = async (invitationId: string, email: string, role: "admin" | "user") => {
    try {
      const { data, error } = await supabase.functions.invoke("activate-invited-user", {
        body: {
          resendInvite: true,
          email,
          role,
          redirectTo: `${window.location.origin}/set-password`,
        },
      });

      if (error) throw error;
      const result = typeof data === "string" ? JSON.parse(data) : data;
      if (!result?.success) throw new Error(result?.error || t("users.invitationResendError"));

      toast({
        title: t("users.invitationResent"),
        description: t("users.invitationResentDescription"),
      });
      fetchUsers();
    } catch (error) {
      console.error("Error resending invitation email:", error);
      toast({
        title: t("common.error"),
        description: error instanceof Error ? error.message : t("users.invitationResendError"),
        variant: "destructive",
      });
    }
  };

  const activateInvitedUser = async (invitation: UserWithRole) => {
    try {
      const { data, error } = await supabase.functions.invoke("activate-invited-user", {
        body: {
          invitationId: invitation.invitation_id,
          redirectTo: `${window.location.origin}/set-password`,
        },
      });

      if (error) throw error;

      const result = typeof data === "string" ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || "Aktivierung fehlgeschlagen");
      }

      toast({
        title: t("users.userActivated"),
        description: result.message || t("users.userActivatedDescription"),
      });
      fetchUsers();
    } catch (error) {
      console.error("Error activating user:", error);
      toast({
        title: t("common.error"),
        description: error instanceof Error ? error.message : t("users.activationError"),
        variant: "destructive",
      });
    }
  };

  const formatExpirationDate = (expiresAt: string) => {
    const date = new Date(expiresAt);
    const now = new Date();
    const daysLeft = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysLeft <= 0) return t("users.expired");
    if (daysLeft === 1) return t("users.expiresIn1Day");
    return t("users.expiresInDays").replace("{days}", String(daysLeft));
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="animate-pulse text-muted-foreground">{t("common.loading")}</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          {t("users.management")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {users.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">
            {t("users.noUsers")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("users.user")}</TableHead>
                <TableHead>{t("users.company")}</TableHead>
                <TableHead>{t("users.role")}</TableHead>
                <TableHead>{T("userMeters.column")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => {
                const cannotModify = isLastAdminSelf(user.user_id, user.role);
                const isInvited = user.status === "invited";
                
                return (
                  <TableRow key={user.id} className={isInvited ? "opacity-70" : ""}>
                    <TableCell>
                      {isInvited ? (
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div>
                            <p className="font-medium text-muted-foreground">
                              {t("users.pendingInvitation")}
                            </p>
                            <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <EditUserDialog
                          user={user}
                          onSuccess={fetchUsers}
                          trigger={
                            <div className="flex items-center gap-2 hover:bg-muted/50 rounded-md p-1 -m-1 transition-colors cursor-pointer">
                              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                                <User className="h-4 w-4 text-primary" />
                              </div>
                              <div>
                                <p className="font-medium hover:underline">
                                  {user.contact_person || t("users.unknown")}
                                </p>
                                <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                                  {user.email || user.user_id}
                                </p>
                              </div>
                            </div>
                          }
                        />
                      )}
                    </TableCell>
                    <TableCell>{user.company_name || "-"}</TableCell>
                    <TableCell>
                      {isInvited ? (
                        <div className="flex items-center gap-2 text-muted-foreground">
                          {user.role === "admin" ? (
                            <>
                              <Shield className="h-3 w-3" />
                              {t("users.admin")}
                            </>
                          ) : (
                            <>
                              <User className="h-3 w-3" />
                              {t("users.userRole")}
                            </>
                          )}
                        </div>
                      ) : (
                        <Select
                          value={user.role === "admin" ? "admin" : (user.custom_role_id || "no-role")}
                          onValueChange={(value: string) =>
                            updateUserRole(user.user_id, value)
                          }
                        >
                          <SelectTrigger className="w-[180px]">
                            <SelectValue>
                              {user.role === "admin"
                                ? t("users.admin")
                                : user.custom_role_id
                                  ? customRoles.find(r => r.id === user.custom_role_id)?.name || "–"
                                  : "–"}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">
                              <div className="flex items-center gap-2">
                                <Shield className="h-3 w-3" />
                                {t("users.admin")}
                              </div>
                            </SelectItem>
                            {customRoles
                              .filter((role) => role.name.toLowerCase() !== "administrator")
                              .map((role) => (
                              <SelectItem key={role.id} value={role.id}>
                                <div className="flex items-center gap-2">
                                  {role.is_system_role ? <Shield className="h-3 w-3" /> : <User className="h-3 w-3" />}
                                  {role.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell>
                      {isInvited ? (
                        <span className="text-muted-foreground">–</span>
                      ) : user.role === "admin" ? (
                        <Badge variant="outline" className="whitespace-nowrap">{T("userMeters.badgeAdmin")}</Badge>
                      ) : (() => {
                        const names = meterGrants?.[user.user_id] ?? [];
                        const openMeters = () => setMetersTarget({ userId: user.user_id, name: user.contact_person || user.email || t("users.unknown") });
                        const label = names.length === 0
                          ? T("userMeters.badgeNone")
                          : names.length === 1 ? T("userMeters.badgeOne") : T("userMeters.badgeCount").replace("{count}", names.length.toLocaleString("de-DE"));
                        const badge = (
                          <button type="button" onClick={openMeters} aria-label={`${T("userMeters.manage")}: ${label}`} data-testid={`user-meters-badge-${user.user_id}`}>
                            <Badge variant={names.length === 0 ? "outline" : "secondary"} className="whitespace-nowrap cursor-pointer">
                              <Gauge className="h-3 w-3 mr-1" />
                              {label}
                            </Badge>
                          </button>
                        );
                        if (names.length === 0) return badge;
                        return (
                          <Tooltip>
                            <TooltipTrigger asChild>{badge}</TooltipTrigger>
                            <TooltipContent>
                              <ul className="text-xs space-y-0.5">
                                {names.slice(0, 12).map((n, i) => <li key={`${n}-${i}`}>{n}</li>)}
                                {names.length > 12 && <li>{T("userMeters.tooltipMore").replace("{count}", String(names.length - 12))}</li>}
                              </ul>
                            </TooltipContent>
                          </Tooltip>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      {isInvited ? (
                        <div className="space-y-1">
                          <Badge variant="secondary" className="flex items-center gap-1 w-fit">
                            <Clock className="h-3 w-3" />
                            {t("users.invited")}
                          </Badge>
                          {user.expires_at && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <CalendarClock className="h-3 w-3" />
                              {formatExpirationDate(user.expires_at)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <Badge variant={user.is_blocked ? "destructive" : "default"}>
                          {user.is_blocked ? t("common.blocked") : t("common.active")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {isInvited ? (
                        <RowActions
                          items={[
                            { label: t("users.activateUser"), icon: CheckCircle, onClick: () => activateInvitedUser(user) },
                            { label: t("users.resendInvitation"), icon: Send, onClick: () => resendInvitation(user.invitation_id!, user.email!, user.role) },
                            { label: "Startpasswort vergeben", icon: KeyRound, onClick: () => setTempPwTarget({ email: user.email, label: user.email }) },
                            { label: t("users.revokeInvitation"), icon: Trash2, variant: "destructive", onClick: () => revokeInvitation(user.invitation_id!) },
                          ]}
                        />
                      ) : (
                        <RowActions
                          items={[
                            {
                              label: user.is_blocked ? t("users.unblock") : t("users.block"),
                              icon: user.is_blocked ? UserCheck : UserX,
                              disabled: cannotModify && !user.is_blocked,
                              onClick: () => toggleBlockUser(user.user_id, user.is_blocked),
                            },
                            {
                              label: "Startpasswort vergeben",
                              icon: KeyRound,
                              hidden: user.user_id === currentUser?.id,
                              onClick: () => setTempPwTarget({ userId: user.user_id, email: user.email, label: user.contact_person || user.email }),
                            },
                            {
                              label: t("users.manageLocations"),
                              icon: MapPin,
                              hidden: user.role === "admin",
                              render: (
                                <EditUserLocationsDialog
                                  userId={user.user_id}
                                  userName={user.contact_person || t("users.unknown")}
                                />
                              ),
                            },
                            {
                              label: T("userMeters.manage"),
                              icon: Gauge,
                              hidden: user.role === "admin",
                              onClick: () => setMetersTarget({ userId: user.user_id, name: user.contact_person || user.email || t("users.unknown") }),
                            },
                            {
                              label: t("common.delete"),
                              icon: Trash2,
                              variant: "destructive",
                              render: (
                                <DeleteUserDialog
                                  userId={user.user_id}
                                  userName={user.contact_person || t("users.unknown")}
                                  isAdmin={user.role === "admin"}
                                  adminCount={adminCount}
                                  onSuccess={fetchUsers}
                                />
                              ),
                            },
                          ]}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <SetTempPasswordDialog
        open={!!tempPwTarget}
        onOpenChange={(o) => { if (!o) setTempPwTarget(null); }}
        userId={tempPwTarget?.userId}
        email={tempPwTarget?.email}
        label={tempPwTarget?.label}
      />
      <EditUserMetersDialog
        open={!!metersTarget}
        onOpenChange={(o) => { if (!o) setMetersTarget(null); }}
        userId={metersTarget?.userId ?? null}
        userName={metersTarget?.name ?? ""}
      />
    </Card>
  );
};

export default UserManagement;
