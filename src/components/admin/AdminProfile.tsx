import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, UserCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateShort } from '../../lib/format';
import type { SafeUser } from '../../types/agricycle';

interface AdminProfileProps {
  user: SafeUser;
  onUpdated: (user: SafeUser) => void;
}

export function AdminProfile({ user, onUpdated }: AdminProfileProps) {
  const [name, setName] = useState(user.name);
  const [organization, setOrganization] = useState(user.organization);
  const [department, setDepartment] = useState(user.department || 'System Administration & Compliance');
  const [phone, setPhone] = useState(user.phone || '');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!name.trim() || !organization.trim()) {
      setError('Administrator name and organization cannot be empty.');
      return;
    }

    setSaving(true);
    try {
      const { user: updated } = await api.updateProfile(user.id, {
        name: name.trim(),
        organization: organization.trim(),
        department: department.trim(),
        sector: 'Platform Administrator',
        phone: phone.trim(),
      });
      onUpdated(updated);
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#EFF5EF] text-[#245D43] flex items-center justify-center shrink-0">
          <UserCircle2 className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">{user.name}</h2>
          <p className="text-sm text-[#647067]">
            {user.organization} · System Administrator · Member since{' '}
            {formatDateShort(user.createdAt)}
          </p>
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
          Administrator Account Details
        </h3>

        {error && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-sm text-[#245D43] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Administrator profile updated.</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="adm-prof-name" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Full Name
            </label>
            <input
              id="adm-prof-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <div>
            <label htmlFor="adm-prof-org" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Organization
            </label>
            <input
              id="adm-prof-org"
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <div>
            <label htmlFor="adm-prof-dept" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Department / Office
            </label>
            <input
              id="adm-prof-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <div>
            <label htmlFor="adm-prof-phone" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Contact Number
            </label>
            <input
              id="adm-prof-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <div>
            <label htmlFor="adm-prof-email" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Email Address
            </label>
            <input
              id="adm-prof-email"
              type="email"
              value={user.email}
              disabled
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-[#F7F8F5] text-sm text-[#647067]"
            />
          </div>

          <div>
            <label htmlFor="adm-prof-role" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Assigned Role
            </label>
            <input
              id="adm-prof-role"
              type="text"
              value="Administrator (Platform Governance)"
              disabled
              className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-[#F7F8F5] text-sm text-[#647067]"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
