import mongoose, { Schema, type Document } from 'mongoose';

export type UserRole = 'customer' | 'agent' | 'admin';
export type AuthProvider = 'local' | 'google' | 'both';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string | null;
  googleId: string | null;
  authProvider: AuthProvider;
  avatarUrl: string | null;
  role: UserRole;
  failedLoginAttempts: number;
  lockUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: null, select: false },
    googleId: { type: String, default: null, unique: true, sparse: true },
    authProvider: { type: String, enum: ['local', 'google', 'both'], default: 'local' },
    avatarUrl: { type: String, default: null },
    role: { type: String, enum: ['customer', 'agent', 'admin'], default: 'customer', index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const UserModel = mongoose.model<IUser>('User', userSchema);
