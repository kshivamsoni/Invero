import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Logo } from './Logo'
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

  const handleSelect = (page: PageId) => {
    onNavigate(page)
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[#2A2C2A] bg-[#101110]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/60"
            aria-label="Go to Inventoro home"
          >
            <Logo />
          </button>

          <span className="hidden h-5 w-px bg-[#2A2C2A] lg:block" aria-hidden="true" />

          <nav
            className="hidden items-center gap-1 lg:flex"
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
                  className={`group relative inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 font-mono text-[12px] font-semibold uppercase tracking-[0.025em] transition-all duration-150 ${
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
                      className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-[#EBCB45]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Right utility status pill on desktop */}
        <div className="hidden items-center gap-3 lg:flex">
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#2A2C2A] bg-[#161716] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EBCB45]" aria-hidden="true" />
            <span>Industry 4.0 Suite</span>
          </div>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-[#2A2C2A] bg-[#1B1C1B] text-[#F2F2ED] transition hover:border-[#3B3D39] lg:hidden"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          className="border-t border-[#2A2C2A] bg-[#121312] px-4 py-3 lg:hidden"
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

