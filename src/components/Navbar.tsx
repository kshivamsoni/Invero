import { useState } from 'react'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { Logo } from './Logo'
import { useTheme } from '../context/ThemeContext'
import type { PageId } from '../types/inventory'

interface NavbarProps {
  activePage: PageId
  onNavigate: (page: PageId) => void
  criticalAlertCount?: number
}

interface NavItem {
  id: PageId
  label: string
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'forecast', label: 'Forecast' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'reorders', label: 'Reorders' },
  { id: 'simulator', label: 'Simulator' },
]

export function Navbar({
  activePage,
  onNavigate,
  criticalAlertCount,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { isLight, toggleTheme } = useTheme()

  const handleSelect = (page: PageId) => {
    onNavigate(page)
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[#2A2C2A] bg-[#101110]/85 backdrop-blur-md">
      <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 xl:grid xl:grid-cols-[1fr_auto_1fr] xl:gap-4">
        {/* Far left: Invero logo */}
        <div className="flex shrink-0 items-center xl:justify-self-start">
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/60"
            aria-label="Go to Invero home"
          >
            <Logo />
          </button>
        </div>

        {/* Center: Main navigation tabs centered relative to the viewport */}
        <nav
          className="hidden items-center justify-center gap-1 xl:flex xl:justify-self-center"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id
            const badge =
              item.id === 'alerts' && criticalAlertCount && criticalAlertCount > 0
                ? criticalAlertCount
                : undefined
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 font-mono text-[12px] font-semibold uppercase tracking-[0.025em] transition-all duration-150 ${
                  isActive
                    ? 'bg-[#1B1C1B] text-[#F2F2ED] ring-1 ring-inset ring-[#323431]'
                    : 'text-[#9C9E98] hover:bg-[#1B1C1B]/60 hover:text-[#F2F2ED]'
                }`}
              >
                <span>{item.label}</span>
                {badge !== undefined && (
                  <span
                    className={`tabular-nums rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${
                      isActive
                        ? 'bg-[#E5534B]/20 text-[#FF8A84] ring-1 ring-inset ring-[#E5534B]/35'
                        : 'bg-[#1F201F] text-[#E5534B] ring-1 ring-inset ring-[#2F312F]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
                {isActive && (
                  <span
                    className="nav-active-bar absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-[#EBCB45]"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </nav>

        {/* Far right: Theme toggle + Industry 4.0 Suite badge on desktop */}
        <div className="hidden shrink-0 items-center gap-2.5 xl:flex xl:justify-self-end">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            className="interactive-btn group inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#2A2C2A] bg-[#161716] text-[#9C9E98] hover:border-[#3B3D39] hover:text-[#F2F2ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/60"
          >
            <span className="inline-flex transition-transform duration-200 group-hover:rotate-12">
              {isLight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </span>
          </button>
          <div className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#2A2C2A] bg-[#161716] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#EBCB45]" aria-hidden="true" />
            <span>Industry 4.0 Suite</span>
          </div>
        </div>

        {/* Mobile / tablet theme toggle + menu button */}
        <div className="flex shrink-0 items-center gap-2 xl:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#2A2C2A] bg-[#1B1C1B] text-[#F2F2ED] transition hover:border-[#3B3D39]"
          >
            {isLight ? <Moon className="h-4.5 w-4.5" /> : <Sun className="h-4.5 w-4.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#2A2C2A] bg-[#1B1C1B] text-[#F2F2ED] transition hover:border-[#3B3D39]"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile / tablet navigation drawer */}
      {mobileOpen && (
        <nav
          className="border-t border-[#2A2C2A] bg-[#121312] px-4 py-3 xl:hidden"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id
              const badge =
                item.id === 'alerts' && criticalAlertCount && criticalAlertCount > 0
                  ? criticalAlertCount
                  : undefined
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex cursor-pointer items-center justify-between rounded-lg px-3.5 py-2.5 text-left font-mono text-[12px] font-semibold uppercase tracking-[0.025em] transition ${
                    isActive
                      ? 'bg-[#1B1C1B] text-[#EBCB45] ring-1 ring-inset ring-[#323431]'
                      : 'text-[#9C9E98] hover:bg-[#1B1C1B]/60 hover:text-[#F2F2ED]'
                  }`}
                >
                  <span>{item.label}</span>
                  {badge !== undefined && (
                    <span className="tabular-nums rounded bg-[#E5534B]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#FF8A84] ring-1 ring-inset ring-[#E5534B]/30">
                      {badge} critical
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex items-center gap-2 border-t border-[#2A2C2A] pt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-[#6E706A]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EBCB45]" aria-hidden="true" />
            <span>Industry 4.0 Suite</span>
          </div>
        </nav>
      )}
    </header>
  )
}

