import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  Home, 
  Settings, 
  BarChart3, 
  Mic, 
  Menu, 
  X,
  Bell
} from 'lucide-react';
import { useSocket } from '../contexts/SocketContext';

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { connected, extensionStatus } = useSocket();
  const location = useLocation();

  React.useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const navigation = [
    { name: 'Dashboard', href: '/', icon: Home },
    { name: 'İstatistikler', href: '/statistics', icon: BarChart3 },
    { name: 'Sesli Sohbet', href: '/voice', icon: Mic, comingSoon: true },
    { name: 'Ayarlar', href: '/settings', icon: Settings },
  ];

  const isActive = (path) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  return (
    <div className="bg-slate-950">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed inset-y-0 left-0 z-50 w-60 bg-slate-900 dark:bg-slate-950 shadow-2xl transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:!translate-x-0 border-r border-slate-800
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="flex items-center justify-between h-14 px-5 border-b border-slate-800">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center mr-3">
              <span className="text-white text-sm font-bold">G</span>
            </div>
            <h1 className="text-lg font-bold text-white">GOKOPOS</h1>
          </div>
          <button
            className="lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <nav className="mt-4 px-3">
          <div className="space-y-0.5">
            {navigation.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={`
                    group flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-200
                    ${isActive(item.href)
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }
                  `}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon className={`mr-3 h-5 w-5 ${isActive(item.href) ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                  <span className="flex-1">{item.name}</span>
                  {item.comingSoon && (
                    <span className="ml-2 rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      Yakında
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>

        {/* Connection Status */}
        <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-slate-800 bg-slate-900/50">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Sunucu</span>
              <div className="flex items-center">
                {connected ? (
                  <>
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full mr-1.5 animate-pulse"></div>
                    <span className="text-emerald-400 font-medium">Bağlı</span>
                  </>
                ) : (
                  <>
                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full mr-1.5"></div>
                    <span className="text-red-400 font-medium">Kesik</span>
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Extension</span>
              <div className="flex items-center">
                {extensionStatus.connected ? (
                  <>
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full mr-1.5 animate-pulse"></div>
                    <span className="text-emerald-400 font-medium">Aktif</span>
                  </>
                ) : (
                  <>
                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full mr-1.5"></div>
                    <span className="text-red-400 font-medium">Pasif</span>
                  </>
                )}
              </div>
            </div>
            <div className="pt-2 mt-2 border-t border-slate-800 text-[11px] text-slate-500">
              Yapımcı: <span className="text-slate-300 font-medium">Güray ÖZŞEKER</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="lg:pl-60">
        {/* Top bar */}
        <div className="sticky top-0 z-30 bg-slate-950/80 backdrop-blur-md border-b border-slate-800">
          <div className="flex items-center justify-between h-10 px-3">
            <button
              className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-slate-800"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-5 h-5 text-slate-300" />
            </button>

            <div className="flex-1 lg:hidden" />

            <div className="flex items-center gap-1">
              <button className="p-1.5 rounded text-slate-300 hover:text-white hover:bg-slate-800 relative">
                <Bell className="w-4 h-4" />
              </button>
              <div className="w-px h-5 bg-slate-800 mx-1" />
              <div className="flex items-center gap-1.5">
                <div className="w-6 h-6 bg-gradient-to-br from-blue-500 to-indigo-600 rounded flex items-center justify-center">
                  <span className="text-white text-xs font-semibold">A</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Page content */}
        <main className="flex-1 bg-slate-950 min-h-[calc(100vh-2.5rem)]">
          <div className="p-2">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
