import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Mail, Building2, User, Phone, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { api } from '../lib/api';
import type { SafeUser, UserRole } from '../types/agricycle';

interface AuthScreenProps {
  onAuthenticated: (user: SafeUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [portalRole, setPortalRole] = useState<UserRole>('BUYER');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regOrg, setRegOrg] = useState('');
  const [regSector, setRegSector] = useState('Renewable Energy Project Developer');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await api.login({
        email: email.trim(),
        password,
        expectedRole: portalRole,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!regName.trim() || !regOrg.trim() || !regEmail.trim() || !regPassword) {
      setError('Please complete all required fields to register your buyer account.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try {
      const { user } = await api.registerBuyer({
        name: regName.trim(),
        organization: regOrg.trim(),
        email: regEmail.trim(),
        password: regPassword,
        sector: regSector,
        phone: regPhone.trim(),
      });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoCredentials = async (role: UserRole) => {
    setError(null);
    setMode('login');
    setPortalRole(role);
    const demoEmail =
      role === 'BUYER'
        ? 'buyer@agricycle.ph'
        : role === 'COORDINATOR'
          ? 'coordinator@agricycle.ph'
          : role === 'LGU'
            ? 'lgu@agricycle.ph'
            : 'admin@agricycle.ph';
    const demoPass = 'demo123';
    setEmail(demoEmail);
    setPassword(demoPass);

    setLoading(true);
    try {
      const { user } = await api.login({
        email: demoEmail,
        password: demoPass,
        expectedRole: role,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quick sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F5] flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Brand & Business Context Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl p-6 inline-block shadow-xs">
            <BrandLogo variant="full" />
          </div>

          <div className="space-y-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#202B25] tracking-tight leading-snug">
              Community-Based Biomass Information &amp; Market Linkage
            </h1>
            <p className="text-base text-[#647067] leading-relaxed">
              Discover verified agricultural biomass availability across local farming cooperatives, submit supply coordination inquiries, and request customized supply assessment reports.
            </p>
          </div>

          <div className="bg-white border border-[#E1E8E2] rounded-xl p-5 space-y-3">
            <p className="text-sm font-semibold text-[#202B25]">How AgriCycle connects buyers</p>
            <ul className="space-y-2.5 text-sm text-[#647067]">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                <span>Explore LGU-validated biomass availability and source locations</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                <span>Send non-binding inquiries directly to the cooperative hub</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                <span>Request customized supply feasibility reports for your projects</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Sign-In / Registration Card */}
        <div className="lg:col-span-7">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl p-6 sm:p-8 shadow-sm">
            {/* Role Portal Selector */}
            {mode === 'login' ? (
              <div className="mb-6">
                <span className="block text-xs font-semibold text-[#647067] mb-2">
                  Select Portal Role
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#F7F8F5] border border-[#E1E8E2] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setPortalRole('BUYER');
                      setError(null);
                    }}
                    className={`py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      portalRole === 'BUYER'
                        ? 'bg-[#245D43] text-white shadow-xs'
                        : 'text-[#647067] hover:text-[#202B25]'
                    }`}
                  >
                    Buyer / Inquirer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalRole('COORDINATOR');
                      setError(null);
                    }}
                    className={`py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      portalRole === 'COORDINATOR'
                        ? 'bg-[#245D43] text-white shadow-xs'
                        : 'text-[#647067] hover:text-[#202B25]'
                    }`}
                  >
                    Cooperative Hub
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalRole('LGU');
                      setError(null);
                    }}
                    className={`py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      portalRole === 'LGU'
                        ? 'bg-[#245D43] text-white shadow-xs'
                        : 'text-[#647067] hover:text-[#202B25]'
                    }`}
                  >
                    LGU / Institutional
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalRole('ADMIN');
                      setError(null);
                    }}
                    className={`py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      portalRole === 'ADMIN'
                        ? 'bg-[#245D43] text-white shadow-xs'
                        : 'text-[#647067] hover:text-[#202B25]'
                    }`}
                  >
                    Administrator
                  </button>
                </div>
              </div>
            ) : (
              <div className="mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#245D43] hover:underline"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Sign In
                </button>
              </div>
            )}

            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#202B25]">
                {mode === 'login'
                  ? portalRole === 'BUYER'
                    ? 'Sign in to Buyer Portal'
                    : portalRole === 'COORDINATOR'
                      ? 'Sign in to Cooperative Portal'
                      : portalRole === 'LGU'
                        ? 'Sign in to LGU Institutional Portal'
                        : 'Sign in to Administrator Console'
                  : 'Register as a Buyer'}
              </h2>
              <p className="text-sm text-[#647067] mt-1">
                {mode === 'login'
                  ? portalRole === 'BUYER'
                    ? 'Access verified biomass listings, manage inquiries, and request assessment reports.'
                    : portalRole === 'COORDINATOR'
                      ? 'Validate biomass records, manage buyer inquiries, and coordinate hub services.'
                      : portalRole === 'LGU'
                        ? 'View regional biomass availability, GIS distributions, planning analytics, and submit institutional feedback.'
                        : 'Manage user accounts, approved role assignments, standardized reference data, and system audit logs.'
                  : 'Create an institutional buyer account to submit biomass inquiries and request supply reports.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-5" noValidate>
                <div>
                  <label htmlFor="login-email" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] placeholder:text-[#98A39B] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-12 pl-10 pr-11 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] placeholder:text-[#98A39B] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#647067] hover:text-[#202B25] rounded-md"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>

                {/* Quick Role Access */}
                <div className="pt-4 border-t border-[#E1E8E2] space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#647067]">
                    <span className="font-semibold text-[#202B25]">Quick Role Access</span>
                    <span className="font-mono-num">Password: demo123</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => fillDemoCredentials('BUYER')}
                      className="h-11 px-3 rounded-xl border border-[#C5DBC8] bg-[#EFF5EF] hover:bg-[#E2EFE3] text-[#245D43] text-xs font-semibold transition-colors text-left flex items-center justify-between gap-1 cursor-pointer"
                    >
                      <span className="truncate">Buyer Account</span>
                      <span className="font-normal text-[#647067] shrink-0">Elena S.</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => fillDemoCredentials('COORDINATOR')}
                      className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-[#F7F8F5] hover:bg-[#ECEFEA] text-[#202B25] text-xs font-semibold transition-colors text-left flex items-center justify-between gap-1 cursor-pointer"
                    >
                      <span className="truncate">Coordinator</span>
                      <span className="font-normal text-[#647067] shrink-0">Arvin J.</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => fillDemoCredentials('LGU')}
                      className="h-11 px-3 rounded-xl border border-[#C5DBC8] bg-white hover:bg-[#EFF5EF] text-[#245D43] text-xs font-semibold transition-colors text-left flex items-center justify-between gap-1 cursor-pointer"
                    >
                      <span className="truncate">LGU Account</span>
                      <span className="font-normal text-[#647067] shrink-0">Clarissa B.</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => fillDemoCredentials('ADMIN')}
                      className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-[#202B25] text-xs font-semibold transition-colors text-left flex items-center justify-between gap-1 cursor-pointer"
                    >
                      <span className="truncate">Admin Account</span>
                      <span className="font-normal text-[#647067] shrink-0">Ramon V.</span>
                    </button>
                  </div>
                </div>

                {portalRole === 'BUYER' && (
                  <p className="text-center text-sm text-[#647067] pt-1">
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError(null);
                      }}
                      className="font-semibold text-[#245D43] hover:underline cursor-pointer"
                    >
                      Register as Buyer
                    </button>
                  </p>
                )}
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-name" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                      Full Name <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-name"
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="e.g. Maria Clara"
                        className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-org" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                      Organization / Company <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-org"
                        type="text"
                        value={regOrg}
                        onChange={(e) => setRegOrg(e.target.value)}
                        placeholder="e.g. Caraga Green Power"
                        className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-sector" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                      Industry / Buyer Profile
                    </label>
                    <select
                      id="reg-sector"
                      value={regSector}
                      onChange={(e) => setRegSector(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                    >
                      <option>Renewable Energy Project Developer</option>
                      <option>Biomass Processing Company</option>
                      <option>Agricultural Feedstock Buyer</option>
                      <option>Feasibility Study Consultant</option>
                      <option>Institutional Investor / Researcher</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                      Contact Number (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reg-phone"
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+63 917 000 0000"
                        className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                    Email Address <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="procurement@company.com"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                  />
                </div>

                <div>
                  <label htmlFor="reg-password" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                    Password <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Creating account...' : 'Create Buyer Account'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      <footer className="max-w-5xl w-full mx-auto pt-8 text-center text-xs text-[#647067]">
        AgriCycle Community-Based Biomass Information Management System · Butuan City, Philippines
      </footer>
    </div>
  );
}
