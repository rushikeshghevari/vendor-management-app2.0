import { Setting } from '@modules/settings';
import { SETTINGS_SEED } from '../seedConstants';
import { ensureExists } from '../seedHelpers';

export async function seedSettings(): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;

  for (const def of SETTINGS_SEED) {
    const result = await ensureExists(
      Setting,
      { key: def.key },
      () =>
        Setting.create({
          key: def.key,
          value: def.value,
          dataType: def.dataType,
          category: def.category,
          description: def.description,
          isEditable: def.isEditable,
        }),
      `Setting "${def.key}"`,
    );
    if (result.created) created += 1;
    else skipped += 1;
  }

  return { created, skipped };
}
