import argon2 from 'argon2';

export const ARGON2_PARAMS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id, ...ARGON2_PARAMS });
}

export async function verifyPassword(input: {
  storedHash: string;
  password: string;
}): Promise<boolean> {
  try {
    return await argon2.verify(input.storedHash, input.password);
  } catch {
    return false;
  }
}
