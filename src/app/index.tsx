import { Pressable, Text, View } from 'react-native';

import { useDemoRole } from '@/state/demo-role';

export default function StartScreen() {
  const { signIn } = useDemoRole();
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: 12, padding: 24 }}>
      <Pressable onPress={() => signIn('student')}><Text>Student</Text></Pressable>
      <Pressable onPress={() => signIn('prowadzacy')}><Text>Prowadząca</Text></Pressable>
      <Pressable onPress={() => signIn('admin')}><Text>Admin</Text></Pressable>
    </View>
  );
}
