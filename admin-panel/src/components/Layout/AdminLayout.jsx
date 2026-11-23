import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, CalendarDays, Store, BarChart3, Users, Scissors } from 'lucide-react';

export default function AdminLayout({ role }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);
  const mobileItems = role === 'owner'
    ? [{ to: '/owner/dashboard', label: 'Overview', Icon: LayoutDashboard }, { to: '/owner/bookings', label: 'Bookings', Icon: CalendarDays }, { to: '/owner/services', label: 'Services', Icon: Scissors }, { to: '/owner/salon', label: 'Salon', Icon: Store }]
    : [{ to: '/super-admin/dashboard', label: 'Overview', Icon: LayoutDashboard }, { to: '/super-admin/bookings', label: 'Bookings', Icon: CalendarDays }, { to: '/super-admin/salons', label: 'Salons', Icon: Store }, { to: '/super-admin/customers', label: 'People', Icon: Users }];

  return (
    <div className="min-h-screen bg-[#fcfcfc] overflow-x-hidden">
      {/* Sidebar Overlay (Mobile only) */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={closeSidebar}
        />
      )}

      <Sidebar role={role} isOpen={isSidebarOpen} onClose={closeSidebar} />
      
      <Header toggleSidebar={toggleSidebar} />
      
      <main className={`transition-all duration-300 min-h-screen pt-16 ${isSidebarOpen ? 'lg:ml-64' : 'ml-0 lg:ml-64'}`}>
        <div className="p-4 pb-24 md:p-8 md:pb-8">
          <Outlet />
        </div>
      </main>
      <nav aria-label="Dashboard navigation" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-stone-200 bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(20,20,20,.08)] backdrop-blur-xl lg:hidden">
        {mobileItems.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} onClick={closeSidebar} className={({ isActive }) => `flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold ${isActive ? 'text-amber-700' : 'text-gray-500'}`}>
            <Icon size={19} strokeWidth={2.1} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
