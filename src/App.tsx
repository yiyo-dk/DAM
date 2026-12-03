import { useEffect, useState } from 'react';
import {
  fetchSessionProfile,
  getDemoCurrentUser,
  getDemoProfiles,
  onSignedOut,
  setDemoCurrentUser,
  signOut,
} from './api';
import styles from './App.module.css';
import { AppLayout } from './components/layout/AppLayout';
import { LoadingSkeleton } from './components/ui/StateFeedback';
import { isSupabaseConfigured } from './lib/supabase';
import { DEFAULT_NAV_BY_ROLE, ROLE_LABELS } from './types/navigation';
import type { UserProfile } from './types/therapy';
import { DoctorPortal } from './views/DoctorPortal';
import { InteractiveBoard } from './views/InteractiveBoard';
import { Login } from './views/Login';
import { NursePanel } from './views/NursePanel';

interface WorkspaceProps {
  authUser?: UserProfile;
  onLogout?: () => void;
}

function Workspace({ authUser, onLogout }: WorkspaceProps) {
  const isDemoMode = !authUser;
  const demoProfiles = isDemoMode ? getDemoProfiles() : [];

  const [demoUser, setCurrentUser] = useState<UserProfile | null>(() =>
    authUser ? null : getDemoCurrentUser(),
  );
  const currentUser = (authUser ?? demoUser) as UserProfile;
  const navItems = DEFAULT_NAV_BY_ROLE[currentUser.role];
  const [activeNavId, setActiveNavId] = useState<string>(navItems[0].id);

  const activeItem =
    navItems.find((item) => item.id === activeNavId) ?? navItems[0];

  function handleSwitchDemoUser(userId: string) {
    const res = setDemoCurrentUser(userId);
    if (!res.ok) return;
    setCurrentUser(res.data);
    setActiveNavId(DEFAULT_NAV_BY_ROLE[res.data.role][0].id);
  }

  const demoSwitcherSlot = isDemoMode ? (
    <div className={styles.roleSwitcher}>
      <label htmlFor="demo-role-select" className="sr-only">
        Cambiar perfil de demostración
      </label>
      <select
        id="demo-role-select"
        className={`${styles.roleSelect} dam-mono`}
        aria-label="Cambiar perfil de demostración"
        value={currentUser.id}
        onChange={(e) => handleSwitchDemoUser(e.target.value)}
      >
        {demoProfiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {ROLE_LABELS[profile.role]} · {profile.fullName}
          </option>
        ))}
      </select>
    </div>
  ) : undefined;

  function renderWorkspace() {
    if (currentUser.role === 'ADMIN_DAM' && activeItem.id === 'despacho') {
      return <InteractiveBoard key={currentUser.id} />;
    }

    if (currentUser.role === 'MEDICO') {
      return <DoctorPortal key={currentUser.id} currentUser={currentUser} />;
    }

    if (currentUser.role === 'ENFERMERO') {
      return <NursePanel key={currentUser.id} currentUser={currentUser} />;
    }

    return (
      <section className={`${styles.workspace} dam-surface`}>
        <div className={`${styles.card} dam-inner`}>
          <p className="dam-field-label">Vista en desarrollo</p>
          <h1 className={styles.cardTitle}>{activeItem.label}</h1>
          <p className={styles.cardBody}>
            Esta sección administrativa está planificada para la integración de
            gestión de catálogo y reportes generales de <code>ADMIN_DAM</code>.
          </p>
        </div>
      </section>
    );
  }

  return (
    <AppLayout
      items={navItems}
      activeItemId={activeItem.id}
      onSelectItem={setActiveNavId}
      user={{
        fullName: currentUser.fullName,
        role: currentUser.role,
        institutionName: currentUser.institutionName,
      }}
      onLogout={onLogout}
      rightSlot={demoSwitcherSlot}
    >
      {renderWorkspace()}
    </AppLayout>
  );
}

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: UserProfile };

function AuthGate() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    void fetchSessionProfile().then((res) => {
      if (cancelled) return;
      setAuth(
        res.ok && res.data
          ? { status: 'signedIn', user: res.data }
          : { status: 'signedOut' },
      );
    });

    const unsubscribe = onSignedOut(() => setAuth({ status: 'signedOut' }));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  if (auth.status === 'loading') {
    return <LoadingSkeleton rows={2} label="Verificando sesión" />;
  }

  if (auth.status === 'signedOut') {
    return (
      <Login onSignedIn={(user) => setAuth({ status: 'signedIn', user })} />
    );
  }

  return (
    <Workspace
      key={auth.user.id}
      authUser={auth.user}
      onLogout={() => void signOut()}
    />
  );
}

export function App() {
  return isSupabaseConfigured() ? <AuthGate /> : <Workspace />;
}
