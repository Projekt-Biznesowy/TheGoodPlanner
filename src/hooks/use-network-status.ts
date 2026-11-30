import { useNetworkState } from 'expo-network';

/** Subset of Expo's network state used to derive offline status. */
export interface NetworkStateSnapshot {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
}

/** Normalized connectivity flags consumed by screens and banners. */
export interface NetworkStatus {
  isOffline: boolean;
  isConnected: boolean | undefined;
  isInternetReachable: boolean | undefined;
}

/**
 * Derives `isOffline` from a network state reading without flashing offline while
 * the initial reading is still unresolved (`undefined` or `null`).
 */
export function deriveNetworkStatus(state: NetworkStateSnapshot): NetworkStatus {
  const isConnected = typeof state.isConnected === 'boolean' ? state.isConnected : undefined;
  const isInternetReachable =
    typeof state.isInternetReachable === 'boolean' ? state.isInternetReachable : undefined;

  return {
    isOffline: isConnected === false || isInternetReachable === false,
    isConnected,
    isInternetReachable,
  };
}

/** Subscribes to device/browser network state and returns normalized offline status. */
export function useNetworkStatus(): NetworkStatus {
  const networkState = useNetworkState();
  return deriveNetworkStatus(networkState);
}
