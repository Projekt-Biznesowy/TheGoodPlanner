import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { AppearanceSection, SignOutRow } from '@/components/ui';

export default function AdminSettingsScreen() {
  return (
    <PocPlaceholderScreen title="Ustawienia konta" subtitle="Widok PoC — ustawienia konta administratora.">
      <AppearanceSection />
      <SignOutRow />
    </PocPlaceholderScreen>
  );
}
