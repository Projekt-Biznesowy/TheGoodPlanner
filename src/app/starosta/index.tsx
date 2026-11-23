import { router } from 'expo-router';

import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { Button, SignOutRow } from '@/components/ui';

export default function StarostaHomeScreen() {
  const backToPlan = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/student/plan');
    }
  };

  return (
    <PocPlaceholderScreen
      title="Panel starosty"
      subtitle="Widok PoC — w kolejnych etapach pojawią się tu wnioski o zmianę grupy, edycja przypisań oraz propozycje zmiany sali.">
      <Button label="Wróć do planu" variant="secondary" onPress={backToPlan} />
      <SignOutRow />
    </PocPlaceholderScreen>
  );
}
