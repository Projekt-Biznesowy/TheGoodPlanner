import { describe, expect, jest, test } from '@jest/globals';

import {
  ClassKindColors,
  Colors,
  font,
  InterFamily,
  Radius,
  Spacing,
  Type,
  type ClassKindAll,
} from '@/constants/theme';

jest.mock('@/global.css', () => ({}));

interface FsDirEntry {
  name: string;
  isDirectory: () => boolean;
}

interface FsModule {
  readdirSync: (dir: string, opts: { withFileTypes: true }) => FsDirEntry[];
  readFileSync: (file: string, enc: string) => string;
}

interface PathModule {
  resolve: (...parts: string[]) => string;
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
}

declare const __dirname: string;
declare function require(id: 'node:fs'): FsModule;
declare function require(id: 'node:path'): PathModule;

const fs = require('node:fs');
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name === '__tests__') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('theme tokens', () => {
  test('light and dark color palettes define identical keys', () => {
    const lightKeys = Object.keys(Colors.light).sort();
    const darkKeys = Object.keys(Colors.dark).sort();
    expect(lightKeys).toEqual(darkKeys);
  });

  test('matches Figma Elementy UI PK brand and surface palette', () => {
    expect(Colors.light.primary).toBe('#003571');
    expect(Colors.light.text).toBe('#0D1B2E');
    expect(Colors.light.background).toBe('#F3F5F9');
    expect(Colors.light.success).toBe('#056839');

    expect(Colors.dark.background).toBe('#0A111E');
    expect(Colors.dark.surface).toBe('#131C2C');
    expect(Colors.dark.primary).toBe('#8DB8EC');
    expect(Colors.dark.heroCard).toBe('#0F2547');
    expect(Colors.light.unreadSurface).toBe('#F7FAFE');
    expect(Colors.dark.unreadSurface).toBe('#16233A');
  });

  test('every class kind resolves to valid light and dark theme tokens', () => {
    const kinds: ClassKindAll[] = ['lecture', 'exercise', 'lab', 'project', 'language'];
    for (const kind of kinds) {
      const pair = ClassKindColors[kind];
      expect(Colors.light[pair.bg]).toBeTruthy();
      expect(Colors.light[pair.text]).toBeTruthy();
      expect(Colors.dark[pair.bg]).toBeTruthy();
      expect(Colors.dark[pair.text]).toBeTruthy();
    }
  });

  test('Inter font helper and type scale resolve loaded font families', () => {
    expect(font(400)).toEqual({ fontFamily: InterFamily[400] });
    expect(font(700)).toEqual({ fontFamily: InterFamily[700] });
    expect(font(800)).toEqual({ fontFamily: InterFamily[800] });
    expect(Type.h1.fontSize).toBe(28);
    expect(Type.body.fontSize).toBe(14);
  });

  test('spacing and radius tokens are positive numbers', () => {
    for (const value of Object.values(Spacing)) {
      expect(value).toBeGreaterThan(0);
    }
    for (const value of Object.values(Radius)) {
      expect(value).toBeGreaterThan(0);
    }
  });
});

describe('theme compliance across screens and components', () => {
  test('no hardcoded hex or rgb/rgba color literals in src/app or src/components', () => {
    const targets = [
      ...collectTsFiles(path.join(PROJECT_ROOT, 'src', 'app')),
      ...collectTsFiles(path.join(PROJECT_ROOT, 'src', 'components')),
    ];

    const violations: string[] = [];
    const colorLiteral = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;

    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line: string, index: number) => {
        if (colorLiteral.test(line)) {
          violations.push(`${path.relative(PROJECT_ROOT, file)}:${index + 1}: ${line.trim()}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
