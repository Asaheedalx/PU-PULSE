import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { User } from '../models/User';
import { ROLES } from '../constants/roles';

async function seedAdmin() {
  await connectDatabase();

  const email = env.SEED_ADMIN_EMAIL.toLowerCase().trim();
  const existing = await User.findOne({ email });

  if (existing) {
    console.log(`ℹ️  Admin user already exists: ${existing.email} (role: ${existing.role})`);
    await disconnectDatabase();
    return;
  }

  const passwordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12);
  const admin = await User.create({
    fullName: env.SEED_ADMIN_NAME,
    email,
    passwordHash,
    role: ROLES.ADMIN,
    status: 'ACTIVE',
  });

  console.log(`✅ Seeded initial ADMIN user: ${admin.email} (id: ${admin._id.toString()})`);
  await disconnectDatabase();
}

seedAdmin().catch(async (err) => {
  console.error('❌ Failed to seed admin user:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});

