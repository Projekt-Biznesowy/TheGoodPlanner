import { randomBytes } from 'node:crypto';
import type { Pool } from 'pg';

export async function createDeanGroup(pool: Pool, code = 'GL1'): Promise<{ groupId: string; cohortId: string }> {
  const { rows: faculty } = await pool.query<{ id: string }>(
    "INSERT INTO faculty (code, name) VALUES ($1, 'Test faculty') RETURNING id",
    [`F${randomBytes(6).toString('hex')}`],
  );
  const { rows: field } = await pool.query<{ id: string }>(
    "INSERT INTO field_of_study (faculty_id, name, degree, study_mode) VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME') RETURNING id",
    [faculty[0]!.id],
  );
  const { rows: cohort } = await pool.query<{ id: string }>(
    "INSERT INTO cohort (field_of_study_id, academic_year, semester) VALUES ($1, '2026/2027', 3) RETURNING id",
    [field[0]!.id],
  );
  const { rows: group } = await pool.query<{ id: string }>(
    "INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, $2, 'DEAN') RETURNING id",
    [cohort[0]!.id, code],
  );
  return { groupId: group[0]!.id, cohortId: cohort[0]!.id };
}

export async function assignRole(pool: Pool, userId: string, role: 'admin' | 'starosta'): Promise<void> {
  if (role === 'admin') {
    await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [userId]);
    return;
  }
  const { groupId } = await createDeanGroup(pool);
  await pool.query(
    "INSERT INTO role_assignment (user_id, role, student_group_id) VALUES ($1, 'starosta', $2)",
    [userId, groupId],
  );
}
