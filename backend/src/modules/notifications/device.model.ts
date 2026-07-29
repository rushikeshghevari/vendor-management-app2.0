import type { Types } from 'mongoose';
import { Schema, type Document } from 'mongoose';
import { applyBaseSchema, baseSchemaFields, getModel, type IBaseDocument } from '@shared/database';

/**
 * A registered push-notification target — one physical app install, not
 * one user (supports multiple devices per user, and one device across
 * multiple users if the app supports switching accounts, though this
 * system doesn't today). Lives in the `notifications` module rather than
 * a separate top-level module, the same "one module, several collections"
 * pattern `departments` already uses for `Company`/`Branch`.
 */
export enum DevicePlatform {
  Android = 'ANDROID',
  Ios = 'IOS',
  Web = 'WEB',
}

export interface IUserDevice extends Document, IBaseDocument {
  user: Types.ObjectId;
  /** The raw FCM registration token (Android) / device push token (iOS, once wired) — never the "Expo push token" indirection. */
  fcmToken: string;
  platform: DevicePlatform;
  /** Client-generated stable identifier for this physical install (e.g. `expo-application`'s Android ID) — distinct from `fcmToken`, which rotates; this is what `{user, deviceId}` upserts on. */
  deviceId: string;
  appVersion: string | null;
  lastActive: Date;
  /** False once unregistered (explicit logout) or once FCM reports the token as no longer valid — `NotificationService` only ever sends to `isActive: true` rows. Never hard-deleted, matching every other collection's soft-removal convention. */
  isActive: boolean;
}

const userDeviceSchema = new Schema<IUserDevice>({
  ...baseSchemaFields,
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  fcmToken: { type: String, required: true, trim: true },
  platform: { type: String, enum: Object.values(DevicePlatform), required: true },
  deviceId: { type: String, required: true, trim: true },
  appVersion: { type: String, trim: true, default: null },
  lastActive: { type: Date, required: true, default: () => new Date() },
  isActive: { type: Boolean, default: true },
});

applyBaseSchema(userDeviceSchema);

// One row per (user, physical device) — re-registering the same device
// (app reopen, token refresh) updates this row via upsert instead of
// accumulating duplicates; a user can still have any number of *other*
// devices, each its own row.
userDeviceSchema.index({ user: 1, deviceId: 1 }, { unique: true });
// Looked up when the same token resurfaces under a different deviceId
// (e.g. a reinstall that changed the client-generated id) so the stale
// row can be deactivated rather than left to double-send.
userDeviceSchema.index({ fcmToken: 1 });
userDeviceSchema.index({ user: 1, isActive: 1 });

export const UserDevice = getModel<IUserDevice>('UserDevice', userDeviceSchema);
