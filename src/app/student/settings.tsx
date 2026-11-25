import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { AppearanceSection, SignOutRow } from '@/components/ui';

export default function SettingsScreen() {
  return (
    <PocPlaceholderScreen
      title="Ustawienia"
      subtitle="Widok PoC — ustawienia konta, przypomnień o zajęciach oraz trybu offline.">
      <AppearanceSection />
      <SignOutRow />
    </PocPlaceholderScreen>
  );
}
