import { MotionConfig } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { AuthProvider } from './hooks/useAuth';
import { AppRouter } from './routes/AppRouter';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <AuthProvider>
          <AppRouter />
          <OfflineIndicator />
          <PWAUpdateBanner />
        </AuthProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
