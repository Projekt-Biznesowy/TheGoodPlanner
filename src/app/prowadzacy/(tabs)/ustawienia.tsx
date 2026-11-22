import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { AppearanceSection, SignOutRow } from '@/components/ui';

export default function LecturerSettingsScreen() {
  return (
    <PocPlaceholderScreen title="Ustawienia" subtitle="Widok PoC — ustawienia konta prowadzącej.">
      <AppearanceSection />
      <SignOutRow />
    </PocPlaceholderScreen>
  );
}
