import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { Product, Category } from './models/index.js';
import { kidsClothingProducts } from './seedData.js';

dotenv.config({ path: fileURLToPath(new URL('./.env', import.meta.url)) });
if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured in server/.env.');

try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  const fashion = await Category.findOne({ name: /^Fashion$/i });
  if (!fashion) throw new Error('The existing Fashion category was not found.');

  let inserted = 0;
  let updated = 0;
  for (const product of kidsClothingProducts) {
    const existing = await Product.findOne({ slug: product.slug }) || await Product.findOne({ name: product.name });
    if (existing) {
      const updates = {};
      if (String(existing.category || '') !== String(fashion._id)) updates.category = fashion._id;
      if (existing.subcategory !== "Kids' Clothing") updates.subcategory = "Kids' Clothing";
      if (!existing.images?.length) updates.images = product.images;
      if (!existing.slug) updates.slug = product.slug;
      if (!existing.description) updates.description = product.description;
      if (Object.keys(updates).length) {
        await Product.updateOne({ _id: existing._id }, { $set: updates }, { runValidators: true });
        updated += 1;
      }
    } else {
      await Product.create({ ...product, category: fashion._id, subcategory: "Kids' Clothing", isActive: true });
      inserted += 1;
    }
  }

  console.log(`Kids' Clothing sync complete: ${inserted} inserted, ${updated} metadata repairs, no existing images overwritten.`);
} finally {
  await mongoose.disconnect();
}
