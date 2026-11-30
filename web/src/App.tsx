/**
 * Routes and layout: public login and privacy pages, everything else behind the
 * session, with a bottom navigation for phones (NFR2) and a top menu for the rest.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { api, LOGOUT_EVENT } from './api.ts';
import { t } from './i18n.ts';
import { AccountPage } from './pages/AccountPage.tsx';
import { InventoryPage } from './pages/InventoryPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { MealsPage } from './pages/MealsPage.tsx';
import { PlansPage } from './pages/PlansPage.tsx';
import { PrivacyPage } from './pages/PrivacyPage.tsx';
import { ReceiptPage } from './pages/ReceiptPage.tsx';
import { ShoppingPage } from './pages/ShoppingPage.tsx';
import { UseSoonPage } from './pages/UseSoonPage.tsx';

function Layout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  async function logout() {
    try {
      await api.logout();
    } finally {
      navigate('/login', { replace: true });
    }
  }
  return (
    <div className="shell">
      <header className="top">
        <strong>{t('app.shortName')}</strong>
        <nav className="menu">
          <NavLink to="/plans" data-testid="menu-plans-link">{t('nav.plans')}</NavLink>
          <NavLink to="/privacy" data-testid="menu-privacy-link">{t('nav.privacy')}</NavLink>
          <NavLink to="/account" data-testid="menu-account-link">{t('nav.account')}</NavLink>
          <button type="button" className="link" onClick={() => void logout()} data-testid="menu-logout-button">{t('nav.logout')}</button>
        </nav>
      </header>
      <main className="content">{children}</main>
      <nav className="bottom" data-testid="bottom-nav">
        <NavLink to="/inventory" data-testid="nav-inventory-link">{t('nav.inventory')}</NavLink>
        <NavLink to="/use-soon" data-testid="nav-use-soon-link">{t('nav.useSoon')}</NavLink>
        <NavLink to="/receipt" data-testid="nav-receipt-link">{t('nav.receipt')}</NavLink>
        <NavLink to="/meals" data-testid="nav-meals-link">{t('nav.meals')}</NavLink>
        <NavLink to="/shopping" data-testid="nav-shopping-link">{t('nav.shopping')}</NavLink>
      </nav>
    </div>
  );
}

export function App() {
  const [loggedIn, setLoggedIn] = useState(api.isLoggedIn());

  useEffect(() => {
    const onLogout = () => setLoggedIn(false);
    window.addEventListener(LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(LOGOUT_EVENT, onLogout);
  }, []);

  const guard = (page: ReactNode) => (loggedIn ? <Layout>{page}</Layout> : <Navigate to="/login" replace />);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={loggedIn ? <Navigate to="/inventory" replace /> : <LoginPage onLoggedIn={() => setLoggedIn(true)} />} />
        <Route path="/privacy" element={loggedIn ? <Layout><PrivacyPage /></Layout> : <main className="content"><PrivacyPage /></main>} />
        <Route path="/inventory" element={guard(<InventoryPage />)} />
        <Route path="/use-soon" element={guard(<UseSoonPage />)} />
        <Route path="/receipt" element={guard(<ReceiptPage />)} />
        <Route path="/receipt/:id" element={guard(<ReceiptPage />)} />
        <Route path="/meals" element={guard(<MealsPage />)} />
        <Route path="/shopping" element={guard(<ShoppingPage />)} />
        <Route path="/shopping/:id" element={guard(<ShoppingPage />)} />
        <Route path="/plans" element={guard(<PlansPage />)} />
        <Route path="/account" element={guard(<AccountPage />)} />
        <Route path="*" element={<Navigate to={loggedIn ? '/inventory' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
