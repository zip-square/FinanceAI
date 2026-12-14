import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Mail, Phone, MapPin, Calendar, Shield, Building } from 'lucide-react';
import { userService } from '../../services/userService';
import { ROLE_PERMISSIONS } from '../../data/mockUsers';
import { useAsync } from '../../hooks/useAsync';
import { getInitials } from '../../utils/formatters';
import LoadingState from '../../components/common/LoadingState';
import ErrorState from '../../components/common/ErrorState';
import StatusBadge from '../../components/common/StatusBadge';

export default function UserDetails() {
  const { id } = useParams();
  const fetchUser = useCallback(() => userService.getUserById(id), [id]);
  const { data: user, loading, error, execute } = useAsync(fetchUser, true);

  if (loading) return <LoadingState message="Loading user profile..." />;
  if (error) return <ErrorState message={error} onRetry={execute} />;
  if (!user) return null;

  const perm = ROLE_PERMISSIONS[user.role] || ROLE_PERMISSIONS.Viewer;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link
          to="/users"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-[#2563EB]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to User Management
        </Link>
      </div>

      <div className="enterprise-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-700/60">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-[#2563EB] text-white text-xl font-bold flex items-center justify-center shrink-0">
              {getInitials(user.name)}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{user.name}</h1>
                <StatusBadge status={user.status} />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user.department}</p>
            </div>
          </div>

          <span
            className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border self-start sm:self-center ${perm.badgeClass}`}
          >
            {user.role} Role
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3 text-sm">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Contact &amp; Organization
            </h2>
            <p className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
              <Mail className="h-4 w-4 text-[#2563EB]" /> {user.email}
            </p>
            <p className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
              <Phone className="h-4 w-4 text-[#2563EB]" /> {user.phone || '—'}
            </p>
            <p className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
              <MapPin className="h-4 w-4 text-[#2563EB]" /> {user.location || '—'}
            </p>
            <p className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
              <Building className="h-4 w-4 text-[#2563EB]" /> {user.department || '—'}
            </p>
            <p className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
              <Calendar className="h-4 w-4 text-[#2563EB]" /> Joined {user.joinedDate}
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Role Capabilities (Demo)
            </h2>
            <div className="rounded-xl bg-slate-50 dark:bg-[#111D32] p-4 border border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                <Shield className="h-4 w-4 text-[#2563EB]" />
                {perm.label} Permissions
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {perm.description}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Bio
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {user.bio || 'No bio provided.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
