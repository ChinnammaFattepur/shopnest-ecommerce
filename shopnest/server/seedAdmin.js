import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import { User } from './models/index.js';

dotenv.config();

const targetEmail = 'admin@shopnest.com';

async function promoteExistingAdmin() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required in server/.env');
  if (process.env.ADMIN_PROMOTION_CONFIRM_EMAIL?.trim().toLowerCase() !== targetEmail) {
    throw new Error(`Explicit authorization required. Set ADMIN_PROMOTION_CONFIRM_EMAIL=${targetEmail} for this one-time operation.`);
  }

  await connectDB();

  const matches = await User.countDocuments({ email: targetEmail });
  if (matches !== 1) {
    throw new Error(matches === 0
      ? `No existing account was found for ${targetEmail}; no account was created.`
      : `Found ${matches} records for ${targetEmail}; no records were changed.`);
  }

  const before = await User.findOne({ email: targetEmail }).select('+password');
  if (!before) throw new Error(`No existing account was found for ${targetEmail}; no account was created.`);
  if (!before.isActive) throw new Error('The existing account is inactive; its status was left unchanged.');
  if (!['user', 'admin'].includes(before.role)) throw new Error(`Unexpected role "${before.role}"; no records were changed.`);

  const originalId = String(before._id);
  const originalPasswordHash = before.password;
  const originalName = before.name;
  const originalEmail = before.email;
  const originalAddresses = JSON.stringify(before.addresses || []);

  if (before.role === 'user') {
    const result = await User.updateOne(
      { _id: before._id, role: 'user', isActive: true },
      { $set: { role: 'admin' } }
    );
    if (result.matchedCount !== 1) {
      throw new Error('The account changed during promotion; no further action was taken. Rerun the command to verify its current state.');
    }
  }

  const after = await User.findById(before._id).select('+password');
  if (!after || String(after._id) !== originalId || after.role !== 'admin' || !after.isActive ||
      after.password !== originalPasswordHash || after.name !== originalName || after.email !== originalEmail ||
      JSON.stringify(after.addresses || []) !== originalAddresses) {
    throw new Error('Post-promotion verification failed. The script did not intentionally modify fields other than role.');
  }

  console.log(before.role === 'admin'
    ? `Already an admin; existing account verified: ${targetEmail}`
    : `Existing account promoted successfully: ${targetEmail}`);
  console.log(`Role: ${after.role}`);
  console.log(`Active: ${after.isActive}`);
  console.log(`MongoDB _id preserved: ${originalId}`);
  console.log('Password hash, name, email, and addresses verified unchanged. No account was created.');
}

try {
  await promoteExistingAdmin();
} catch (error) {
  console.error(`Admin promotion failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
