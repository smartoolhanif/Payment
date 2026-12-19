import React, { useEffect, useMemo, useState } from 'react';
import { Download, KeyRound, Plus, Save, ShieldCheck, Trash2, UserPlus, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  Input,
  Modal,
  Select,
  TableWrap,
  Tabs,
  Td,
  Th,
  Toggle,
} from '../../components/ui';
import { userHasPermission } from '../../config/permissions';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { AdminSecurityPolicy, AdminSession, AdminTotpSetup, PermissionDef, RoleRecord, User } from '../../types';
import { downloadCsv } from '../../utils/csv';
import { formatShortDate } from '../../utils/format';

export function AdminRolesPage() {
  const currentUser = useAppStore((s) => s.user);
  const canManage = userHasPermission(currentUser, 'roles.manage');

  const [tab, setTab] = useState('staff');
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionDef[]>([]);
  const [admins, setAdmins] = useState<User[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Role modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleRecord | null>(null);

  // Add admin modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [newAdmin, setNewAdmin] = useState({ name: '', email: '', phone: '', password: '', roleId: 'role_support' });
  const [suspendTarget, setSuspendTarget] = useState<User | null>(null);
  const [revokeSessionTarget, setRevokeSessionTarget] = useState<AdminSession | null>(null);

  // 2FA & security policy state
  const [totpSetup, setTotpSetup] = useState<AdminTotpSetup | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpEnabled, setTotpEnabled] = useState<boolean>(Boolean(currentUser?.twoFactorEnabled));
  const [policy, setPolicy] = useState<AdminSecurityPolicy>({
    enforce2faAdmins: false,
    ipAllowlist: [],
    minPasswordLength: 8,
    requireSymbols: true,
    sessionTtlHours: 24,
  });
  const [ipAllowlistText, setIpAllowlistText] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadAll = async () => {
    const [rList, pList, aList, sList, secPol] = await Promise.all([
      api.adminGetRoles(),
      api.adminGetPermissions(),
      api.adminGetAdmins(),
      api.adminGetSessions(),
      api.adminGetSecurityPolicy(),
    ]);
    setRoles(rList);
    setPermissions(pList);
    setAdmins(aList);
    setSessions(sList);
    setPolicy(secPol);
    setIpAllowlistText((secPol.ipAllowlist ?? []).join('\n'));
    const me = aList.find((x) => x.id === currentUser?.id);
    if (me) setTotpEnabled(Boolean(me.twoFactorEnabled));
  };

  useEffect(() => {
    loadAll().catch(() => toast.error('Failed to load RBAC data'));
  }, []);

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, PermissionDef[]>();
    for (const p of permissions) {
      const list = map.get(p.group) ?? [];
      list.push(p);
      map.set(p.group, list);
    }
    return Array.from(map.entries());
  }, [permissions]);

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter((a) => {
      if (q && !`${a.name} ${a.email} ${a.phone}`.toLowerCase().includes(q)) return false;
      if (roleFilter && a.roleId !== roleFilter) return false;
      return true;
    });
  }, [admins, search, roleFilter]);

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setSelectedPerms(['dashboard.view']);
    setRoleModalOpen(true);
  };

  const openEditRole = (role: RoleRecord) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setSelectedPerms([...role.permissions]);
    setRoleModalOpen(true);
  };

  const togglePerm = (key: string) => {
    setSelectedPerms((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (roleName.trim().length < 2) {
      toast.error('Role name must be at least 2 characters');
      return;
    }
    if (selectedPerms.length === 0) {
      toast.error('Select at least one permission');
      return;
    }
    try {
      await api.adminSaveRole(
        { id: editingRole?.id, name: roleName.trim(), description: roleDesc.trim(), permissions: selectedPerms },
        currentUser.name,
      );
      toast.success(editingRole ? 'Role updated & synced' : 'Custom role created');
      setRoleModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { error?: { message?: string } })?.error?.message ?? 'Could not save role';
      toast.error(msg);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteRoleTarget || !currentUser) return;
    try {
      await api.adminDeleteRole(deleteRoleTarget.id, currentUser.name);
      toast.success('Role deleted');
      setDeleteRoleTarget(null);
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { error?: { message?: string } })?.error?.message ?? 'Cannot delete role';
      toast.error(msg);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (newAdmin.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    try {
      await api.adminCreateAdmin(newAdmin, currentUser.name);
      toast.success('Admin staff account created');
      setAdminModalOpen(false);
      setNewAdmin({ name: '', email: '', phone: '', password: '', roleId: 'role_support' });
      await loadAll();
    } catch (err: unknown) {
      const msg = (err as { error?: { message?: string } })?.error?.message ?? 'Failed to create admin';
      toast.error(msg);
    }
  };

  const handleToggleAdminStatus = async () => {
    if (!suspendTarget || !currentUser) return;
    const nextStatus = suspendTarget.status === 'active' ? 'suspended' : 'active';
    await api.adminUpdateAdmin(suspendTarget.id, { status: nextStatus }, currentUser.name);
    toast.success(`Admin ${nextStatus === 'active' ? 'reactivated' : 'suspended'}`);
    setSuspendTarget(null);
    await loadAll();
  };

  const handleChangeAdminRole = async (adminId: string, roleId: string) => {
    if (!currentUser) return;
    await api.adminUpdateAdmin(adminId, { roleId }, currentUser.name);
    toast.success('Admin role updated');
    await loadAll();
  };

  const handleRevokeSession = async () => {
    if (!revokeSessionTarget || !currentUser) return;
    await api.adminRevokeSession(revokeSessionTarget.id, currentUser.name);
    toast.success('Session revoked');
    setRevokeSessionTarget(null);
    await loadAll();
  };

  const handleExportStaff = () => {
    downloadCsv(
      'admin-staff.csv',
      ['ID', 'Name', 'Email', 'Phone', 'Role', 'Status', '2FA', 'Last Login'],
      filteredAdmins.map((a) => [a.id, a.name, a.email, a.phone, a.roleName ?? a.role, a.status, a.twoFactorEnabled ? 'ON' : 'OFF', a.lastLoginAt ?? 'Never']),
    );
    toast.success('Staff CSV exported');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Admin Users &amp; Roles
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage staff access, custom role permission matrices, and active admin sessions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'staff' && (
            <>
              <Button variant="secondary" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={handleExportStaff}>
                Export CSV
              </Button>
              {canManage && (
                <Button size="sm" leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setAdminModalOpen(true)}>
                  Add Staff
                </Button>
              )}
            </>
          )}
          {tab === 'roles' && canManage && (
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateRole}>
              New Custom Role
            </Button>
          )}
        </div>
      </div>

      <Tabs
        tabs={[
          { id: 'staff', label: `Admin Staff (${admins.length})` },
          { id: 'roles', label: `Roles & Matrix (${roles.length})` },
          { id: 'sessions', label: `Sessions (${sessions.filter((s) => !s.revoked).length})` },
          { id: 'security', label: '2FA & Security Policy' },
        ]}
        activeId={tab}
        onChange={setTab}
      />

      {tab === 'staff' && (
        <Card padding="none" className="overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Input
                placeholder="Search staff by name, email, or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-56">
              <Select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Roles' },
                  ...roles.map((r) => ({ value: r.id, label: r.name })),
                ]}
              />
            </div>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Staff Member</Th>
                <Th>Role</Th>
                <Th>2FA</Th>
                <Th>Status</Th>
                <Th>Last Login</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAdmins.map((admin) => (
                <tr key={admin.id}>
                  <Td>
                    <p className="font-semibold text-slate-900 dark:text-white">{admin.name}</p>
                    <p className="text-xs text-slate-500">{admin.email} · {admin.phone}</p>
                  </Td>
                  <Td>
                    {canManage && admin.id !== currentUser?.id ? (
                      <select
                        value={admin.roleId ?? ''}
                        onChange={(e) => handleChangeAdminRole(admin.id, e.target.value)}
                        className="text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    ) : (
                      <Badge tone={admin.role === 'super_admin' ? 'purple' : 'blue'}>
                        {admin.roleName ?? admin.role}
                      </Badge>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={admin.twoFactorEnabled ? 'green' : 'orange'}>
                      {admin.twoFactorEnabled ? 'Enabled' : 'Off'}
                    </Badge>
                  </Td>
                  <Td>
                    <Badge tone={admin.status === 'active' ? 'green' : 'red'}>
                      {admin.status}
                    </Badge>
                  </Td>
                  <Td className="text-xs text-slate-500">
                    {admin.lastLoginAt ? formatShortDate(admin.lastLoginAt) : 'Never'}
                  </Td>
                  <Td>
                    {canManage && admin.id !== currentUser?.id ? (
                      <Button
                        size="sm"
                        variant={admin.status === 'active' ? 'danger' : 'secondary'}
                        onClick={() => setSuspendTarget(admin)}
                      >
                        {admin.status === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">Current</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {tab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {roles.map((role) => (
            <Card key={role.id} padding="lg" className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">{role.name}</h3>
                  <Badge tone={role.isSystem ? 'purple' : 'cyan'}>
                    {role.isSystem ? 'System' : 'Custom'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{role.description}</p>
                <div className="pt-2 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <span><strong>{role.permissions.length}</strong> permissions</span>
                  <span>·</span>
                  <span><strong>{role.userCount}</strong> staff</span>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Button size="sm" variant="secondary" className="flex-1" onClick={() => openEditRole(role)}>
                  {canManage ? 'Edit Permissions' : 'View Matrix'}
                </Button>
                {canManage && !role.isSystem && (
                  <Button size="sm" variant="danger" onClick={() => setDeleteRoleTarget(role)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'sessions' && (
        <Card padding="none">
          <TableWrap>
            <thead>
              <tr>
                <Th>Admin</Th>
                <Th>IP Address</Th>
                <Th>Device / Agent</Th>
                <Th>Last Active</Th>
                <Th>Status</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <Td>
                    <p className="font-semibold">{s.userName}</p>
                    <p className="text-xs text-slate-500">{s.userEmail}</p>
                  </Td>
                  <Td className="font-mono text-xs">{s.ipAddress}</Td>
                  <Td className="text-xs text-slate-500 max-w-xs truncate">{s.userAgent}</Td>
                  <Td className="text-xs text-slate-500">{formatShortDate(s.lastActiveAt)}</Td>
                  <Td>
                    <Badge tone={s.revoked ? 'red' : 'green'}>
                      {s.revoked ? 'Revoked' : 'Active'}
                    </Badge>
                  </Td>
                  <Td>
                    {canManage && !s.revoked ? (
                      <Button
                        size="sm"
                        variant="danger"
                        leftIcon={<XCircle className="h-3.5 w-3.5" />}
                        onClick={() => setRevokeSessionTarget(s)}
                      >
                        Revoke
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                My TOTP Two-Factor Auth
              </h3>
              <Badge tone={totpEnabled ? 'green' : 'orange'}>{totpEnabled ? 'Enabled' : 'Disabled'}</Badge>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Protect your admin account with Google Authenticator, Authy, or 1Password using RFC 6238 time-based codes.
            </p>

            {!totpEnabled && !totpSetup && (
              <Button
                size="md"
                onClick={async () => {
                  const setup = await api.adminGenerate2faSetup(currentUser?.email ?? 'admin@demo.com');
                  setTotpSetup(setup);
                  setTotpCode('');
                }}
              >
                Set Up Authenticator App
              </Button>
            )}

            {totpSetup && !totpEnabled && (
              <div className="space-y-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="p-3 bg-white rounded-xl border border-slate-200 shrink-0">
                    <QRCodeSVG value={totpSetup.otpauthUrl} size={132} />
                  </div>
                  <div className="space-y-2 text-xs min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white">Scan QR or enter secret manually:</p>
                    <code className="block px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px] break-all">
                      {totpSetup.secret}
                    </code>
                    <p className="text-slate-500">Save your backup recovery codes in a safe place:</p>
                    <div className="grid grid-cols-2 gap-1 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                      {totpSetup.backupCodes.map((code) => (
                        <span key={code} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
                          {code}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 items-end">
                  <Input
                    label="6-digit verification code"
                    placeholder="123456"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  />
                  <Button
                    size="md"
                    onClick={async () => {
                      if (totpCode.length !== 6) {
                        toast.error('Enter the 6-digit code from your authenticator app');
                        return;
                      }
                      await api.adminToggleUser2fa(currentUser!.id, true, currentUser!.name);
                      setTotpEnabled(true);
                      setTotpSetup(null);
                      setTotpCode('');
                      toast.success('2FA enabled on your admin account');
                      await loadAll();
                    }}
                  >
                    Verify &amp; Enable
                  </Button>
                </div>
              </div>
            )}

            {totpEnabled && (
              <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
                  Two-factor authentication is active on your account.
                </p>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    await api.adminToggleUser2fa(currentUser!.id, false, currentUser!.name);
                    setTotpEnabled(false);
                    toast.success('2FA disabled');
                    await loadAll();
                  }}
                >
                  Disable
                </Button>
              </div>
            )}
          </Card>

          <Card padding="lg" className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Admin Security Policy</h3>
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                <Toggle
                  checked={policy.enforce2faAdmins}
                  onChange={(checked) => setPolicy({ ...policy, enforce2faAdmins: checked })}
                  label="Enforce 2FA for all admin staff"
                  disabled={!canManage}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Min Password Length"
                  type="number"
                  min={8}
                  max={32}
                  value={policy.minPasswordLength}
                  onChange={(e) => setPolicy({ ...policy, minPasswordLength: Number(e.target.value) })}
                  disabled={!canManage}
                />
                <Input
                  label="Session TTL (hours)"
                  type="number"
                  min={1}
                  max={168}
                  value={policy.sessionTtlHours}
                  onChange={(e) => setPolicy({ ...policy, sessionTtlHours: Number(e.target.value) })}
                  disabled={!canManage}
                />
              </div>

              <Toggle
                checked={policy.requireSymbols}
                onChange={(checked) => setPolicy({ ...policy, requireSymbols: checked })}
                label="Require symbols in staff passwords"
                disabled={!canManage}
              />

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Admin IP Allow-List (one IP or CIDR per line; leave empty to allow all)
                </label>
                <textarea
                  rows={3}
                  placeholder={'103.145.72.10\n192.168.1.0/24'}
                  value={ipAllowlistText}
                  onChange={(e) => setIpAllowlistText(e.target.value)}
                  disabled={!canManage}
                  className="w-full font-mono text-xs rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-4 focus:border-blue-500 focus:ring-blue-500/15 disabled:opacity-60"
                />
              </div>

              {canManage && (
                <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Button
                    size="md"
                    loading={savingPolicy}
                    leftIcon={<Save className="h-4 w-4" />}
                    onClick={async () => {
                      setSavingPolicy(true);
                      try {
                        const list = ipAllowlistText
                          .split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean);
                        await api.adminSaveSecurityPolicy({ ...policy, ipAllowlist: list }, currentUser!.name);
                        setPolicy((p) => ({ ...p, ipAllowlist: list }));
                        toast.success('Admin security policy updated');
                      } catch {
                        toast.error('Failed to save policy');
                      } finally {
                        setSavingPolicy(false);
                      }
                    }}
                  >
                    Save Policy
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Create / Edit Role Modal with Checkbox Matrix */}
      <Modal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={editingRole ? `Role Permissions · ${editingRole.name}` : 'Create Custom Role'}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Role Name"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              disabled={!canManage || editingRole?.slug === 'super_admin'}
              required
            />
            <Input
              label="Description"
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              disabled={!canManage}
            />
          </div>

          <div className="max-h-80 overflow-y-auto pr-1 space-y-4">
            {groupedPermissions.map(([group, items]) => (
              <div key={group} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {group}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map((p) => {
                    const checked = editingRole?.slug === 'super_admin' || selectedPerms.includes(p.key);
                    return (
                      <label key={p.key} className="flex items-start gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canManage || editingRole?.slug === 'super_admin'}
                          onChange={() => togglePerm(p.key)}
                          className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          <span className="font-semibold text-slate-800 dark:text-slate-100 block">{p.label}</span>
                          <span className="font-mono text-[10px] text-slate-400">{p.key}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setRoleModalOpen(false)}>Close</Button>
            {canManage && editingRole?.slug !== 'super_admin' && (
              <Button type="submit">Save Role</Button>
            )}
          </div>
        </form>
      </Modal>

      {/* Add Admin Staff Modal */}
      <Modal open={adminModalOpen} onClose={() => setAdminModalOpen(false)} title="Add Admin Staff Member">
        <form onSubmit={handleCreateAdmin} className="space-y-3">
          <Input label="Full Name" value={newAdmin.name} onChange={(e) => setNewAdmin((f) => ({ ...f, name: e.target.value }))} required />
          <Input label="Email" type="email" value={newAdmin.email} onChange={(e) => setNewAdmin((f) => ({ ...f, email: e.target.value }))} required />
          <Input label="Phone" value={newAdmin.phone} onChange={(e) => setNewAdmin((f) => ({ ...f, phone: e.target.value }))} required />
          <Input label="Initial Password (min 8 chars)" type="password" value={newAdmin.password} onChange={(e) => setNewAdmin((f) => ({ ...f, password: e.target.value }))} required />
          <div>
            <Select
              label="Assign Role"
              value={newAdmin.roleId}
              onChange={(e) => setNewAdmin((f) => ({ ...f, roleId: e.target.value }))}
              options={roles.map((r) => ({ value: r.id, label: r.name }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setAdminModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create Admin</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteRoleTarget)}
        onClose={() => setDeleteRoleTarget(null)}
        onConfirm={handleDeleteRole}
        title="Delete custom role?"
        description={`This permanently removes "${deleteRoleTarget?.name}".`}
        confirmLabel="Delete Role"
        destructive
      />

      <ConfirmModal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        onConfirm={handleToggleAdminStatus}
        title={suspendTarget?.status === 'active' ? 'Suspend admin access?' : 'Reactivate admin access?'}
        description={`Change status for ${suspendTarget?.email}? This action is logged.`}
        confirmLabel={suspendTarget?.status === 'active' ? 'Suspend' : 'Activate'}
        destructive={suspendTarget?.status === 'active'}
      />

      <ConfirmModal
        open={Boolean(revokeSessionTarget)}
        onClose={() => setRevokeSessionTarget(null)}
        onConfirm={handleRevokeSession}
        title="Revoke active session?"
        description={`Force sign-out for ${revokeSessionTarget?.userEmail} (${revokeSessionTarget?.ipAddress})?`}
        confirmLabel="Revoke"
        destructive
      />
    </div>
  );
}
