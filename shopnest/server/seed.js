import dotenv from 'dotenv';
import connectDB from './config/db.js';
import { Product, Category, Setting } from './models/index.js';
import { products, categories } from './seedData.js';

dotenv.config();

await connectDB();

const ids = {};
for (const c of categories) {
  const doc = await Category.findOneAndUpdate(
    { name: c.name },
    { $set: { name: c.name, description: c.description, image: c.image, isActive: true } },
    { upsert: true, new: true }
  );
  ids[c.name] = doc._id;
}

for (const p of products) {
  await Product.findOneAndUpdate(
    { name: p.name },
    { $set: { ...p, category: ids[p.category], isActive: true } },
    { upsert: true, new: true }
  );
}

const existingSettings = await Setting.findOne();
if (!existingSettings) {
  await Setting.create({});
}

console.log(`ShopNest sample data seeded (${categories.length} categories, ${products.length} products)`);
process.exit(0);
