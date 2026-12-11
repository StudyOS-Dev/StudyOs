import Sidebar from './Sidebar';
import AppHeader from './AppHeader';

/**
 * Shared top-level application shell composing Sidebar, AppHeader,
 * ambient background glows, and a scrollable main content region.
 */
export default function AppShell({
  activePage = 'dashboard',
  primaryAction,
  headerLeftContent,
  headerRightActions,
  children,
}) {
  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex flex-col lg:flex-row">
      <Sidebar
        activePage={activePage}
        onPrimaryAction={primaryAction?.onClick}
        primaryActionLabel={primaryAction?.label}
      />

      <AppHeader
        leftContent={headerLeftContent}
        rightActions={headerRightActions}
      />

      <main className="flex-1 lg:ml-[280px] lg:pt-16 min-h-screen relative overflow-x-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 lg:left-[280px] overflow-hidden"
        >
          <div className="absolute -top-32 right-0 w-[520px] h-[520px] rounded-full bg-[#2e5bff]/10 blur-[120px]" />
          <div className="absolute bottom-0 left-1/4 w-[440px] h-[440px] rounded-full bg-[#8b5cf6]/8 blur-[120px]" />
        </div>

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-8">
          {children}
        </div>
      </main>
    </div>
  );
}
