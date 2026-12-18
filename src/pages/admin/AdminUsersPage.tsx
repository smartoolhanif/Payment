import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button, Card, Input, Select, TableWrap, Td, Th } from '../../components/ui';
import { api } from '../../services/api';
import { useAppStore } from '../../store/useAppStore';
import type { Plan, User } from '../../types';
import { formatBdt, formatShortDate } from '../../utils/format';

export function AdminUsersPage() {
  const navigate = useNavigate();
  const currentUser = useAppStore((s) => s.user);
  const setUser = useAppStore((s) => s.setUser);
  const [users, setUsers] = useState<User[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    const [u, p] = await Promise.all([api.adminGetUsers(), api.adminGetAllPlans()]);
    setUsers(u);
    setPlans(p);
  }, []);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Users ({users.length})</h1>
        <div className="sm:w-72">
          <Input
            placeholder="Search name, email, phone..."
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Card padding="none">
        <TableWrap>
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Role</Th>
              <Th>Plan</Th>
              <Th>Balance</Th>
              <Th>Status</Th>
              <Th>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id}>
                <Td>
                  <p className="font-bold text-slate-900 dark:text-white">{u.name}</p>
                  <p className="text-xs text-slate-400">{u.email} · {u.phone}</p>
                </Td>
                <Td>
                  <Badge tone={u.role === 'user' ? 'neutral' : 'purple'} className="capitalize">
                    {u.role.replace('_', ' ')}
                  </Badge>
                </Td>
                <Td className="min-w-[160px]">
                  <Select
                    value={u.planId}
                    onChange={async (e) => {
                      const nextPlan = plans.find((p) => p.id === e.target.value);
                      if (!nextPlan || !currentUser) return;
                      await api.adminUpdateUser(
                        u.id,
                        {
                          planId: nextPlan.id,
                          planExpiresAt: new Date(Date.now() + nextPlan.durationDays * 86400000).toISOString(),
                        },
                        currentUser.name,
                      );
                      toast.success(`Assigned ${nextPlan.nameEn} to ${u.name}`);
                      loadData();
                    }}
                    options={plans.map((p) => ({ value: p.id, label: p.nameEn }))}
                  />
                  <p className="text-[11px] text-slate-400 mt-1">Exp {formatShortDate(u.planExpiresAt)}</p>
                </Td>
                <Td className="font-bold tabular-nums">{formatBdt(u.walletBalance, 0)}</Td>
                <Td>
                  <Badge tone={u.status === 'active' ? 'green' : 'red'} className="capitalize">
                    {u.status}
                  </Badge>
                </Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={u.status === 'active' ? 'danger' : 'secondary'}
                      onClick={async () => {
                        if (!currentUser) return;
                        await api.adminUpdateUser(
                          u.id,
                          { status: u.status === 'active' ? 'suspended' : 'active' },
                          currentUser.name,
                        );
                        toast.success(u.status === 'active' ? 'User suspended' : 'User activated');
                        loadData();
                      }}
                    >
                      {u.status === 'active' ? 'Suspend' : 'Activate'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setUser(u);
                        toast.success(`Impersonating ${u.name}`);
                        navigate('/app');
                      }}
                    >
                      Impersonate
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
