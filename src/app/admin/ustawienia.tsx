import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { SignOutRow } from '@/components/ui/sign-out-row';

export default function AdminSettingsScreen() {
  return (
    <PocPlaceholderScreen title="Ustawienia konta" subtitle="Widok PoC — ustawienia konta administratora.">
      <SignOutRow />
    </PocPlaceholderScreen>
  );
}
