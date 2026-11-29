import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { useNetworkState } from 'expo-network';
import { isValidElement, type ReactElement, type ReactNode } from 'react';

import { OfflineBanner } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { deriveNetworkStatus, useNetworkStatus } from '@/hooks/use-network-status';
import { useTheme } from '@/hooks/use-theme';

jest.mock('@/global.css', () => ({}));
jest.mock('expo-network', () => ({
  useNetworkState: jest.fn(),
}));
jest.mock('@/hooks/use-theme', () => ({
  useTheme: jest.fn(),
}));

const mockUseNetworkState = jest.mocked(useNetworkState);
const mockUseTheme = jest.mocked(useTheme);

function collectText(node: ReactNode): string[] {
  const texts: string[] = [];

  function visit(current: ReactNode): void {
    if (typeof current === 'string' || typeof current === 'number') {
      const value = String(current);
      if (value.length > 0) {
        texts.push(value);
      }
      return;
    }
    if (Array.isArray(current)) {
      for (const child of current) {
        visit(child);
      }
      return;
    }
    if (isValidElement(current)) {
      const element = current as ReactElement<Record<string, unknown>>;
      if (element.props.children !== undefined) {
        visit(element.props.children as ReactNode);
      }
    }
  }

  visit(node);
  return texts;
}

function OfflineBannerScreen({ storedAt }: { storedAt?: Date | string | null }) {
  const status = useNetworkStatus();
  return status.isOffline ? OfflineBanner({ storedAt }) : null;
}

beforeEach(() => {
  mockUseNetworkState.mockReset();
  mockUseTheme.mockReturnValue(Colors.light);
});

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

describe('useNetworkStatus offline banner transitions', () => {
  test('unresolved initial reading keeps OfflineBanner hidden without flashing offline', () => {
    mockUseNetworkState.mockReturnValue({});

    expect(OfflineBannerScreen({ storedAt: new Date(2026, 10, 13, 8, 2) })).toBeNull();
  });

  test('toggling network state between online, offline, and online toggles OfflineBanner visibility', () => {
    const storedAt = new Date(2026, 10, 13, 8, 2);

    mockUseNetworkState.mockReturnValue({
      isConnected: true,
      isInternetReachable: true,
    });
    expect(OfflineBannerScreen({ storedAt })).toBeNull();

    mockUseNetworkState.mockReturnValue({
      isConnected: false,
      isInternetReachable: false,
    });
    const offlineTree = OfflineBannerScreen({ storedAt });
    expect(isValidElement(offlineTree)).toBe(true);
    expect(collectText(offlineTree)).toEqual([
      'Jesteś offline',
      'Pokazujemy zapisane dane z 13.11, 8:02.',
    ]);

    mockUseNetworkState.mockReturnValue({
      isConnected: true,
      isInternetReachable: true,
    });
    expect(OfflineBannerScreen({ storedAt })).toBeNull();
  });

  test('connected network with unreachable internet shows OfflineBanner and hides it once reachable', () => {
    mockUseNetworkState.mockReturnValue({
      isConnected: true,
      isInternetReachable: false,
    });
    const offlineTree = OfflineBannerScreen({});
    expect(isValidElement(offlineTree)).toBe(true);
    expect(collectText(offlineTree)).toEqual([
      'Jesteś offline',
      'Pokazujemy zapisane dane z urządzenia.',
    ]);

    mockUseNetworkState.mockReturnValue({
      isConnected: true,
      isInternetReachable: true,
    });
    expect(OfflineBannerScreen({})).toBeNull();
  });
});
