import Workspace from '@/components/workspace';
import { AuthGate } from '@/components/auth-gate';

export default function App() {
  return (
    <AuthGate>
      {(user) => <Workspace key={user.uid} currentUser={user} />}
    </AuthGate>
  );
}
