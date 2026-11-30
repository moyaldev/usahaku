import React, { useState } from 'react';
import { Store } from 'lucide-react';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { ToastContainer } from './components/ui/ToastContainer';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoginScreen } from './components/auth/LoginScreen';
import { LicenseGateScreen } from './components/auth/LicenseGateScreen';
import { DashboardPage } from './pages/DashboardPage';
import { SalesPage } from './pages/SalesPage';
import { ProductsPage } from './pages/ProductsPage';
import { PricingCalculatorPage } from './pages/PricingCalculatorPage';
import { CustomersPage } from './pages/CustomersPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { FinancePage } from './pages/FinancePage';
import { OrdersCalendarPage } from './pages/OrdersCalendarPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsBackupPage } from './pages/SettingsBackupPage';
import { LicenseAdminPage } from './pages/LicenseAdminPage';

const UsahaKuShell: React.FC = () => {
  const {
    user,
    authLoading,
    authSubmitting,
    authError,
    syncLoading,
    licenseLoading,
    hasLicenseAccess,
    isAdmin,
    isSyncingWrite,
    signInWithGoogle,
    activePage,
    setActivePage,
  } = useStore();
  const { t } = usePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openQuickSaleModal, setOpenQuickSaleModal] = useState(false);

  if (authLoading || (user && (licenseLoading || (hasLicenseAccess && syncLoading)))) {
    return (
      <div className="min-h-screen bg-[#F7F8FC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-[14px] bg-[#15803D] text-white flex items-center justify-center mb-4 shadow-[0_8px_20px_rgba(21,128,61,0.28)]">
          <Store className="w-6 h-6" />
        </div>
        <p className="text-sm font-bold text-[#0F3D2E]">
          {authLoading
            ? t('Memeriksa sesi akun...', 'Checking account session...')
            : licenseLoading
            ? t('Memverifikasi lisensi akses...', 'Verifying access license...')
            : t('Menyinkronkan data usaha dari cloud...', 'Syncing business data from cloud...')}
        </p>
        <p className="text-xs text-[#5D677B] mt-1">
          {t(
            'Mohon tunggu sebentar, pencatatan Anda sedang disiapkan.',
            'Please wait a moment while your workspace is being prepared.'
          )}
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <OfflineIndicator />
        <LoginScreen
          onLogin={signInWithGoogle}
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
        <LicenseGateScreen />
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
      case 'laporan':
        return <ReportsPage />;
      case 'pengaturan':
        return <SettingsBackupPage />;
      case 'lisensi':
        return isAdmin ? <LicenseAdminPage /> : <DashboardPage onOpenNewSale={handleQuickSale} />;
      default:
        return <DashboardPage onOpenNewSale={handleQuickSale} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FC] text-[#182230]">
      <OfflineIndicator />
      <div className="min-h-screen flex flex-1">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          collapsed={sidebarCollapsed}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <TopHeader
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onQuickSale={handleQuickSale}
          />

        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {renderPage()}
        </main>

        <footer className="hidden lg:flex px-6 py-4 border-t border-[#E8EBF2] bg-white/80 text-xs text-[#5D677B] items-center justify-between gap-2">
          <span>
            {t(
              'UsahaKu — Kelola Usaha Lebih Mudah, Kembangkan Lebih Cepat.',
              'UsahaKu — Manage Your Business Easier, Grow Faster.'
            )}
          </span>
          <span>
            {isSyncingWrite
              ? t('Menyimpan perubahan ke cloud...', 'Saving changes to cloud...')
              : t('Tersinkronisasi ke Cloud · Mata Uang IDR', 'Synced to Cloud · Currency IDR')}
          </span>
        </footer>
        </div>
      </div>

      <MobileBottomNav onOpenDrawer={() => setMobileMenuOpen(true)} />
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
