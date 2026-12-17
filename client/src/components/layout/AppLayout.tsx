import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import type { UserRole } from '@/api/auth';

type NavItem = { to: string; label: string; roles?: UserRole[] };
type NavGroup = { label: string; items: NavItem[] };

const OWNER: UserRole[] = ['owner'];

const nav: NavGroup[] = [
  {
    label: 'Daily',
    items: [
      { to: '/', label: 'Dashboard' },
      { to: '/billing', label: 'Billing' },
      { to: '/payments', label: 'Payments' },
    ],
  },
  {
    label: 'Stock',
    items: [
      { to: '/inventory', label: 'Inventory' },
      { to: '/purchases', label: 'Purchases', roles: OWNER },
      { to: '/medicines', label: 'Medicines', roles: OWNER },
    ],
  },
  {
    label: 'Parties',
    items: [
      { to: '/customers', label: 'Customers' },
      { to: '/suppliers', label: 'Suppliers', roles: OWNER },
    ],
  },
  {
    label: 'Admin',
    items: [
      { to: '/users', label: 'Users', roles: OWNER },
      { to: '/settings', label: 'Settings', roles: OWNER },
      { to: '/system', label: 'System status', roles: OWNER },
    ],
  },
];

const roleLabel: Record<UserRole, string> = { owner: 'Owner', billing: 'Billing staff' };

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Keep only the menu items this user's role can open; drop empty groups.
  const visibleNav = nav
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.roles || (user && item.roles.includes(user.role))),
    }))
    .filter((group) => group.items.length > 0);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-wrap">
      <nav
        aria-label="Main"
        className="flex flex-[1_1_220px] flex-col gap-0.5 bg-sidebar px-3.5 py-5 text-sm"
      >
        <div className="flex items-center gap-2.5 px-2.5 pb-4">
          <div className="flex size-8 items-center justify-center rounded-lg bg-[#2ba58a] font-bold text-sidebar">
            V
          </div>
          <div>
            <div className="text-[15px] font-semibold text-white">VetStock</div>
            <div className="text-xs text-sidebar-label">[BUSINESS NAME]</div>
          </div>
        </div>

        {visibleNav.map((group) => (
          <div key={group.label} className="mt-2">
            <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-label">
              {group.label}
            </div>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2 ${
                    isActive
                      ? 'bg-sidebar-active text-white'
                      : 'text-sidebar-text hover:bg-[#1f3631] hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}

        {user && (
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-sidebar-active px-3 pt-4">
            <div className="min-w-0">
              <div className="truncate text-sm text-white">{user.name}</div>
              <div className="text-xs text-sidebar-label">{roleLabel[user.role]}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-sidebar-text hover:bg-[#1f3631] hover:text-white"
            >
              Log out
            </button>
          </div>
        )}
      </nav>

      <main className="min-w-0 flex-[999_1_560px] px-8 py-7">
        <Outlet />
      </main>
    </div>
  );
}