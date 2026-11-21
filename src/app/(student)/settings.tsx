import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { SignOutRow } from '@/components/ui/sign-out-row';

export default function SettingsScreen() {
  return (
    <PocPlaceholderScreen
      title="Ustawienia"
      subtitle="Widok PoC — ustawienia konta, przypomnień o zajęciach oraz trybu offline.">
      <SignOutRow />
    </PocPlaceholderScreen>
  );
}
