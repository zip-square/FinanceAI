import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, UserPlus, Edit2, Trash2, Eye } from 'lucide-react';
import { userService } from '../../services/userService';
import { ROLES, ROLE_PERMISSIONS } from '../../data/mockUsers';
import { useAsync } from '../../hooks/useAsync';
import { getInitials } from '../../utils/formatters';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import UserFormModal from '../../components/forms/UserFormModal';

export default function UserManagement() {
  const fetchUsers = useCallback(() => userService.getUsers(), []);
  const { data: users, setData: setUsers, loading, error, execute } = useAsync(fetchUsers, true);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  if (loading) return <LoadingState message="Loading user directory..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;

  const list = users || [];
  const filtered = list.filter((u) => {
    const matchesRole = roleFilter === 'All' || u.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q);
    return matchesRole && matchesQuery;
  });

  const handleSaveUser = async (payload) => {
    if (editingUser) {
      const updated = await userService.updateUser(editingUser.id, payload);
      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? updated : u)));
    } else {
      const created = await userService.createUser(payload);
      setUsers((prev) => [created, ...prev]);
    }
    setModalOpen(false);
    setEditingUser(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await userService.deleteUser(deleteTarget.id);
    setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
    setDeleteTarget(null);
  };

  const handleToggleStatus = async (user) => {
    const nextStatus = user.status === 'Active' ? 'Inactive' : 'Active';
    const updated = await userService.updateUser(user.id, { status: nextStatus });
    setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            User Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage demonstration team members, roles, and active status.
          </p>
        </div>

        <button
          onClick={() => {
            setEditingUser(null);
            setModalOpen(true);
          }}
          className="btn-primary"
        >
          <UserPlus className="h-4 w-4" />
          Add User
        </button>
      </div>

      {/* Filters */}
      <div className="enterprise-card p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or department..."
            className="enterprise-input pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="role-filter" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Role:
          </label>
          <select
            id="role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="enterprise-input w-auto py-2 text-sm"
          >
            <option value="All">All Roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* User Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching users"
          description="Adjust your search query or role filter, or add a new demonstration user."
        />
      ) : (
        <div className="enterprise-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-[#111D32] text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Department</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Last Active</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {filtered.map((u) => {
                  const roleBadge = ROLE_PERMISSIONS[u.role]?.badgeClass || '';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-[#1E314E]/60">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[#2563EB]/15 text-[#2563EB] text-xs font-bold flex items-center justify-center shrink-0">
                            {getInitials(u.name)}
                          </div>
                          <div>
                            <Link
                              to={`/users/${u.id}`}
                              className="font-semibold text-slate-900 dark:text-white hover:text-[#2563EB]"
                            >
                              {u.name}
                            </Link>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${roleBadge}`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                        {u.department || '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <button
                          onClick={() => handleToggleStatus(u)}
                          title="Click to toggle Active/Inactive status"
                        >
                          <StatusBadge status={u.status} />
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                        {u.lastActive}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/users/${u.id}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#111D32] hover:text-[#2563EB]"
                            title="View details"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <button
                            onClick={() => {
                              setEditingUser(u);
                              setModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-[#111D32] hover:text-[#2563EB]"
                            title="Edit user"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(u)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-[#DC4545]/10 hover:text-[#DC4545]"
                            title="Delete user"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <UserFormModal
        isOpen={modalOpen}
        initialUser={editingUser}
        onClose={() => {
          setModalOpen(false);
          setEditingUser(null);
        }}
        onSave={handleSaveUser}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete User"
        message={`Are you sure you want to remove ${deleteTarget?.name} (${deleteTarget?.email}) from the local demonstration directory?`}
        confirmLabel="Delete User"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
