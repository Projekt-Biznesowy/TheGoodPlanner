import { router } from 'expo-router';

import { PocPlaceholderScreen } from '@/components/poc-placeholder-screen';
import { Button } from '@/components/ui';
import { useSession } from '@/state/session';

export default function GroupScreen() {
  const { role } = useSession();

  return (
    <PocPlaceholderScreen
      title="Grupa"
      subtitle="Widok PoC — w kolejnych etapach pojawią się tu Twoje grupy (GL1, lab L3) oraz wnioski o zmianę grupy.">
      {role === 'starosta' ? (
        <Button label="Otwórz panel starosty" onPress={() => router.push('/starosta')} />
      ) : null}
    </PocPlaceholderScreen>
  );
}
