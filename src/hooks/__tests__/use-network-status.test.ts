import { describe, expect, test } from '@jest/globals';

import { deriveNetworkStatus } from '@/hooks/use-network-status';

describe('deriveNetworkStatus', () => {
  test('unresolved initial state does not report offline', () => {
    expect(deriveNetworkStatus({})).toEqual({
      isOffline: false,
      isConnected: undefined,
      isInternetReachable: undefined,
    });
    expect(
      deriveNetworkStatus({
        isConnected: undefined,
        isInternetReachable: undefined,
      }),
    ).toEqual({
      isOffline: false,
      isConnected: undefined,
      isInternetReachable: undefined,
    });
  });

  test('null network fields normalize to undefined without reporting offline', () => {
    expect(
      deriveNetworkStatus({
        isConnected: null,
        isInternetReachable: null,
      }),
    ).toEqual({
      isOffline: false,
      isConnected: undefined,
      isInternetReachable: undefined,
    });
  });

  test('online state reports connected and reachable', () => {
    expect(
      deriveNetworkStatus({
        isConnected: true,
        isInternetReachable: true,
      }),
    ).toEqual({
      isOffline: false,
      isConnected: true,
      isInternetReachable: true,
    });
  });

  test('connected state with unresolved internet reachability does not report offline', () => {
    expect(
      deriveNetworkStatus({
        isConnected: true,
        isInternetReachable: undefined,
      }),
    ).toEqual({
      isOffline: false,
      isConnected: true,
      isInternetReachable: undefined,
    });
    expect(
      deriveNetworkStatus({
        isConnected: true,
        isInternetReachable: null,
      }),
    ).toEqual({
      isOffline: false,
      isConnected: true,
      isInternetReachable: undefined,
    });
  });

  test('disconnected state reports offline', () => {
    expect(
      deriveNetworkStatus({
        isConnected: false,
        isInternetReachable: false,
      }),
    ).toEqual({
      isOffline: true,
      isConnected: false,
      isInternetReachable: false,
    });
    expect(
      deriveNetworkStatus({
        isConnected: false,
        isInternetReachable: undefined,
      }),
    ).toEqual({
      isOffline: true,
      isConnected: false,
      isInternetReachable: undefined,
    });
  });

  test('connected network with unreachable internet reports offline', () => {
    expect(
      deriveNetworkStatus({
        isConnected: true,
        isInternetReachable: false,
      }),
    ).toEqual({
      isOffline: true,
      isConnected: true,
      isInternetReachable: false,
    });
    expect(
      deriveNetworkStatus({
        isConnected: undefined,
        isInternetReachable: false,
      }),
    ).toEqual({
      isOffline: true,
      isConnected: undefined,
      isInternetReachable: false,
    });
  });
});
