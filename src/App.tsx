import React, { useState } from 'react';
import { LogOut, ShieldAlert, Store } from 'lucide-react';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { ToastContainer } from './components/ui/ToastContainer';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoginScreen } from './components/auth/LoginScreen';
import { DashboardPage } from './pages/DashboardPage';
import { SalesPage } from './pages/SalesPage';
import { ProductsPage } from './pages/ProductsPage';
import { PricingCalculatorPage } from './pages/PricingCalculatorPage';
import { CustomersPage } from './pages/CustomersPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { FinancePage } from './pages/FinancePage';
import { OrdersCalendarPage } from './pages/OrdersCalendarPage';
import { NotesPage } from './pages/NotesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsBackupPage } from './pages/SettingsBackupPage';
import { HelpPage } from './pages/HelpPage';
import { LicenseAdminPage } from './pages/LicenseAdminPage';

const UsahaKuShell: React.FC = () => {
  const {
    user,
    authStatus,
    authLoading,
    authSubmitting,
    authError,
    clearAuthError,
    syncLoading,
    hasLicenseAccess,
    isAdmin,
    recentLogins,
    removeRecentLogin,
    loginWithRegistration,
    registerWithRegistration,
    setupFirstAdmin,
    logout,
    activePage,
    setActivePage,
  } = useStore();
  const { t } = usePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openQuickSaleModal, setOpenQuickSaleModal] = useState(false);

  if (authLoading || (user && hasLicenseAccess && syncLoading)) {
    return (
      <div className="min-h-screen bg-[#0F1711] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-[14px] bg-[#F5C438] text-[#0F1711] flex items-center justify-center mb-3 shadow-[0_6px_16px_rgba(245,196,56,0.28)]">
          <Store className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-white">
          {authLoading
            ? t('Memuat sesi...', 'Loading session...')
            : t('Menyiapkan data...', 'Syncing data...')}
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <OfflineIndicator />
        <LoginScreen
          authStatus={authStatus}
          recentLogins={recentLogins}
          onRemoveRecentLogin={removeRecentLogin}
          onLogin={loginWithRegistration}
          onRegister={registerWithRegistration}
          onAdminSetup={setupFirstAdmin}
          onClearError={clearAuthError}
          isLoading={authSubmitting}
          errorMessage={authError}
        />
        <ToastContainer />
      </>
    );
  }

  if (!hasLicenseAccess) {
    return (
      <>
        <OfflineIndicator />
        <div className="min-h-screen bg-[#0F1711] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-[#E9ECEF] rounded-[22px] p-8 shadow-[0_20px_50px_rgba(0,0,0,0.35)] text-center space-y-4">
            <span className="w-12 h-12 mx-auto rounded-[14px] bg-[#FCEAE6] text-[#C25943] flex items-center justify-center">
              <ShieldAlert className="w-6 h-6" />
            </span>
            <h2 className="text-lg font-bold text-[#111827]">
              {t('Akses Dinonaktifkan', 'Access Revoked')}
            </h2>
            <p className="text-xs text-[#6B7280]">
              {t(
                `ID "${user.registrationId}" sedang nonaktif. Hubungi 081997525144.`,
                `ID "${user.registrationId}" is inactive. Contact 081997525144.`
              )}
            </p>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[12px] transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('Kembali', 'Back')}</span>
            </button>
          </div>
        </div>
        <ToastContainer />
      </>
    );
  }

  const handleQuickSale = () => {
    setActivePage('penjualan');
    setOpenQuickSaleModal(true);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onOpenNewSale={handleQuickSale} />;
      case 'penjualan':
        return (
          <SalesPage
            externalOpenNew={openQuickSaleModal}
            onResetExternalOpen={() => setOpenQuickSaleModal(false)}
          />
        );
      case 'produk':
        return <ProductsPage />;
      case 'kalkulator':
        return <PricingCalculatorPage />;
      case 'pelanggan':
        return <CustomersPage />;
      case 'pemasok':
        return <SuppliersPage />;
      case 'pembelian':
        return <PurchasesPage />;
      case 'keuangan':
        return <FinancePage />;
      case 'pesanan':
        return <OrdersCalendarPage />;
      case 'catatan':
        return <NotesPage />;
      case 'laporan':
        return <ReportsPage />;
      case 'bantuan':
        return <HelpPage />;
      case 'pengaturan':
        return <SettingsBackupPage />;
      case 'lisensi':
        return isAdmin ? <LicenseAdminPage /> : <DashboardPage onOpenNewSale={handleQuickSale} />;
      default:
        return <DashboardPage onOpenNewSale={handleQuickSale} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] lg:bg-[#0F1711] text-[#111827]">
      <OfflineIndicator />
      <div className="min-h-screen flex flex-1">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          collapsed={sidebarCollapsed}
        />

        {/* Crisp Light Workspace Sheet Framed Inside Obsidian Green Chassis */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#F8F9FA] lg:my-2.5 lg:mr-2.5 lg:rounded-[24px] lg:shadow-[0_12px_40px_rgba(0,0,0,0.22)] lg:overflow-x-clip">
          <TopHeader
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onQuickSale={handleQuickSale}
          />

          <main className="flex-1 px-4 lg:px-7 pt-1 pb-8 max-w-[1440px] w-full mx-auto">
            {renderPage()}
          </main>
        </div>
      </div>

      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PreferencesProvider>
        <StoreProvider>
          <UsahaKuShell />
        </StoreProvider>
      </PreferencesProvider>
    </ErrorBoundary>
  );
}
