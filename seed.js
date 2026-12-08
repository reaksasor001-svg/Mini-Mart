const bcrypt = require("bcryptjs");
const fs = require("fs");
const mongoose = require("mongoose");
const path = require("path");
const connectDB = require("./config/db");
const Category = require("./models/Category");
const Product = require("./models/Product");
const User = require("./public/User");

const BCRYPT_ROUNDS = 12;

const seedUsers = [
  { role: "admin", fullName: "Mini-Mart Admin", email: "admin@minimart.test" },
  { role: "cashier", fullName: "Sample Cashier", email: "cashier@minimart.test" },
  { role: "stock_staff", fullName: "Sample Stock Staff", email: "stock@minimart.test" },
  { role: "owner", fullName: "Sample Owner", email: "owner@minimart.test" },
  { role: "customer", fullName: "Sample Customer", email: "customer@minimart.test" },
];

const seedCategories = [
  { name: "Drinks", description: "Bottled drinks, juices, tea, and water." },
  { name: "Snacks", description: "Packaged snacks and treats." },
  { name: "Household", description: "Everyday household essentials." },
  { name: "Dairy", description: "Milk, yogurt, cheese, and other dairy products." },
  { name: "Instant Noodles & Food", description: "Instant meals and pantry staples." },
  { name: "Personal Care", description: "Daily hygiene and personal care essentials." },
  { name: "Fruits & Vegetables", description: "Fresh fruit and vegetables." },
];

function dateFromToday(dayOffset) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + dayOffset);
  return date;
}

const seedProducts = [
  { productName: "Spring Water 500ml", category: "Drinks", purchasePrice: 0.2, sellingPrice: 0.45, quantity: 84, lowStockThreshold: 10, expirationDate: dateFromToday(300), image: "/images/products/spring-water-500ml.svg", icon: "💧", color: "#38a3db" },
  { productName: "Cola Can 330ml", category: "Drinks", purchasePrice: 0.42, sellingPrice: 0.75, quantity: 34, lowStockThreshold: 10, expirationDate: dateFromToday(180), image: "/images/products/cola-can-330ml.svg", icon: "🥤", color: "#d94c43" },
  { productName: "Apple Juice 1L", category: "Drinks", purchasePrice: 0.95, sellingPrice: 1.45, quantity: 16, lowStockThreshold: 10, expirationDate: dateFromToday(120), image: "/images/products/apple-juice-1l.svg", icon: "🧃", color: "#eaa52e" },
  { productName: "Lemon Iced Tea 500ml", category: "Drinks", purchasePrice: 0.5, sellingPrice: 0.9, quantity: 23, lowStockThreshold: 10, expirationDate: dateFromToday(90), image: "/images/products/lemon-iced-tea-500ml.svg", icon: "🍋", color: "#79a83b" },
  { productName: "Sparkling Water 1L", category: "Drinks", purchasePrice: 0.35, sellingPrice: 0.7, quantity: 41, lowStockThreshold: 10, expirationDate: dateFromToday(240), image: "/images/products/sparkling-water-1l.svg", icon: "🫧", color: "#4387c7" },
  { productName: "Salted Potato Chips 70g", category: "Snacks", purchasePrice: 0.52, sellingPrice: 0.95, quantity: 2, lowStockThreshold: 10, expirationDate: dateFromToday(150), image: "/images/products/salted-potato-chips-70g.svg", icon: "🍟", color: "#e79832" },
  { productName: "Chocolate Wafer Bar 45g", category: "Snacks", purchasePrice: 0.3, sellingPrice: 0.65, quantity: 38, lowStockThreshold: 10, expirationDate: dateFromToday(270), image: "/images/products/chocolate-wafer-bar-45g.svg", icon: "🍫", color: "#8e5a44" },
  { productName: "Roasted Peanuts 100g", category: "Snacks", purchasePrice: 0.7, sellingPrice: 1.15, quantity: 7, lowStockThreshold: 10, expirationDate: dateFromToday(210), image: "/images/products/roasted-peanuts-100g.svg", icon: "🥜", color: "#b47a3c" },
  { productName: "Butter Cookies 150g", category: "Snacks", purchasePrice: 0.75, sellingPrice: 1.25, quantity: 29, lowStockThreshold: 10, expirationDate: dateFromToday(23), image: "/images/products/butter-cookies-150g.svg", icon: "🍪", color: "#d6a64e" },
  { productName: "Cheese Crackers 90g", category: "Snacks", purchasePrice: 0.6, sellingPrice: 1.1, quantity: 18, lowStockThreshold: 10, expirationDate: dateFromToday(160), image: "/images/products/cheese-crackers-90g.svg", icon: "🧀", color: "#d79437" },
  { productName: "Dishwashing Liquid 500ml", category: "Household", purchasePrice: 1.1, sellingPrice: 1.75, quantity: 24, lowStockThreshold: 10, expirationDate: dateFromToday(720), image: "/images/products/dishwashing-liquid-500ml.svg", icon: "🧽", color: "#47a58c" },
  { productName: "Laundry Detergent Powder 1kg", category: "Household", purchasePrice: 2.4, sellingPrice: 3.6, quantity: 14, lowStockThreshold: 10, expirationDate: dateFromToday(730), image: "/images/products/laundry-detergent-powder-1kg.svg", icon: "🧺", color: "#527eb5" },
  { productName: "Toilet Tissue 4 Rolls", category: "Household", purchasePrice: 1.25, sellingPrice: 1.9, quantity: 32, lowStockThreshold: 10, expirationDate: dateFromToday(900), image: "/images/products/toilet-tissue-4-rolls.svg", icon: "🧻", color: "#64a9bd" },
  { productName: "Multi-purpose Cleaner 500ml", category: "Household", purchasePrice: 1.35, sellingPrice: 2.1, quantity: 21, lowStockThreshold: 10, expirationDate: dateFromToday(600), image: "/images/products/multi-purpose-cleaner-500ml.svg", icon: "✨", color: "#678c55" },
  { productName: "Whole Milk 1L", category: "Dairy", purchasePrice: 1.05, sellingPrice: 1.5, quantity: 3, lowStockThreshold: 10, expirationDate: dateFromToday(16), image: "/images/products/whole-milk-1l.svg", icon: "🥛", color: "#5c9dcc" },
  { productName: "Plain Yogurt 150g", category: "Dairy", purchasePrice: 0.32, sellingPrice: 0.55, quantity: 22, lowStockThreshold: 10, expirationDate: dateFromToday(75), image: "/images/products/plain-yogurt-150g.svg", icon: "🥣", color: "#9b82c4" },
  { productName: "Cheddar Cheese 200g", category: "Dairy", purchasePrice: 1.75, sellingPrice: 2.5, quantity: 12, lowStockThreshold: 10, expirationDate: dateFromToday(120), image: "/images/products/cheddar-cheese-200g.svg", icon: "🧀", color: "#dda637" },
  { productName: "Salted Butter 200g", category: "Dairy", purchasePrice: 1.1, sellingPrice: 1.65, quantity: 19, lowStockThreshold: 10, expirationDate: dateFromToday(160), image: "/images/products/salted-butter-200g.svg", icon: "🧈", color: "#e2b64b" },
  { productName: "Chicken Instant Noodles 70g", category: "Instant Noodles & Food", purchasePrice: 0.18, sellingPrice: 0.35, quantity: 50, lowStockThreshold: 10, expirationDate: dateFromToday(240), image: "/images/products/chicken-instant-noodles-70g.svg", icon: "🍜", color: "#e36d42" },
  { productName: "Spicy Instant Noodles 75g", category: "Instant Noodles & Food", purchasePrice: 0.22, sellingPrice: 0.4, quantity: 45, lowStockThreshold: 10, expirationDate: dateFromToday(200), image: "/images/products/spicy-instant-noodles-75g.svg", icon: "🌶️", color: "#cf4b3b" },
  { productName: "Canned Sardines 155g", category: "Instant Noodles & Food", purchasePrice: 0.8, sellingPrice: 1.25, quantity: 14, lowStockThreshold: 10, expirationDate: dateFromToday(900), image: "/images/products/canned-sardines-155g.svg", icon: "🐟", color: "#4e8ba5" },
  { productName: "White Rice 1kg", category: "Instant Noodles & Food", purchasePrice: 1.3, sellingPrice: 1.85, quantity: 26, lowStockThreshold: 10, expirationDate: dateFromToday(365), image: "/images/products/white-rice-1kg.svg", icon: "🍚", color: "#a58960" },
  { productName: "Bath Soap 100g", category: "Personal Care", purchasePrice: 0.3, sellingPrice: 0.55, quantity: 28, lowStockThreshold: 10, expirationDate: dateFromToday(730), image: "/images/products/bath-soap-100g.svg", icon: "🧼", color: "#5d9fa0" },
  { productName: "Mint Toothpaste 120g", category: "Personal Care", purchasePrice: 0.8, sellingPrice: 1.3, quantity: 11, lowStockThreshold: 10, expirationDate: dateFromToday(600), image: "/images/products/mint-toothpaste-120g.svg", icon: "🪥", color: "#4e9bb5" },
  { productName: "Herbal Shampoo 350ml", category: "Personal Care", purchasePrice: 1.4, sellingPrice: 2.25, quantity: 17, lowStockThreshold: 10, expirationDate: dateFromToday(700), image: "/images/products/herbal-shampoo-350ml.svg", icon: "🧴", color: "#6d9d65" },
  { productName: "Facial Tissue 100 Sheets", category: "Personal Care", purchasePrice: 0.55, sellingPrice: 0.9, quantity: 12, lowStockThreshold: 10, expirationDate: dateFromToday(900), image: "/images/products/facial-tissue-100-sheets.svg", icon: "🧻", color: "#7b91b6" },
  { productName: "Bananas 1kg", category: "Fruits & Vegetables", purchasePrice: 0.6, sellingPrice: 1.1, quantity: 42, lowStockThreshold: 10, expirationDate: dateFromToday(60), image: "/images/products/bananas-1kg.svg", icon: "🍌", color: "#e4bd36" },
  { productName: "Apples 1kg", category: "Fruits & Vegetables", purchasePrice: 1.2, sellingPrice: 1.9, quantity: 18, lowStockThreshold: 10, expirationDate: dateFromToday(90), image: "/images/products/apples-1kg.svg", icon: "🍎", color: "#d3544d" },
  { productName: "Tomatoes 1kg", category: "Fruits & Vegetables", purchasePrice: 0.85, sellingPrice: 1.4, quantity: 29, lowStockThreshold: 10, expirationDate: dateFromToday(45), image: "/images/products/tomatoes-1kg.svg", icon: "🍅", color: "#dd604c" },
  { productName: "Strawberries 250g", category: "Fruits & Vegetables", purchasePrice: 1.1, sellingPrice: 1.8, quantity: 16, lowStockThreshold: 10, expirationDate: dateFromToday(-3), image: "/images/products/strawberries-250g.svg", icon: "🍓", color: "#d84b67" },
];

const legacyProductImages = [
  { productName: "Bottled Water 500ml", category: "Drinks", image: "/images/products/bottled-water-500ml.svg", icon: "💧", color: "#38a3db" },
  { productName: "Orange Juice 1L", category: "Drinks", image: "/images/products/orange-juice-1l.svg", icon: "🧃", color: "#eaa52e" },
  { productName: "Potato Chips 70g", category: "Snacks", image: "/images/products/potato-chips-70g.svg", icon: "🍟", color: "#e79832" },
  { productName: "Chocolate Bar", category: "Snacks", image: "/images/products/chocolate-bar.svg", icon: "🍫", color: "#8e5a44" },
  { productName: "Dish Soap 500ml", category: "Household", image: "/images/products/dish-soap-500ml.svg", icon: "🧽", color: "#47a58c" },
];

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]);
}

function productImageSvg(product) {
  const productName = escapeXml(product.productName);
  const category = escapeXml(product.category);
  const categoryLabel = escapeXml(product.category.toUpperCase());
  const icon = escapeXml(product.icon);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" role="img" aria-labelledby="title description">
  <title id="title">${productName}</title>
  <desc id="description">${category} product illustration</desc>
  <defs>
    <linearGradient id="background" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${product.color}" /><stop offset="1" stop-color="#183448" /></linearGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="12" flood-color="#102636" flood-opacity=".25" /></filter>
  </defs>
  <rect width="640" height="420" rx="32" fill="url(#background)" />
  <circle cx="548" cy="68" r="115" fill="#fff" opacity=".09" />
  <circle cx="72" cy="380" r="145" fill="#fff" opacity=".07" />
  <g filter="url(#shadow)">
    <rect x="232" y="52" width="176" height="204" rx="34" fill="#fff" opacity=".96" />
    <path d="M253 79h134v27H253z" fill="${product.color}" opacity=".28" />
    <text x="320" y="190" text-anchor="middle" font-family="Segoe UI Emoji, Noto Color Emoji, sans-serif" font-size="82">${icon}</text>
  </g>
  <text x="320" y="316" text-anchor="middle" fill="#fff" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700">${productName}</text>
  <text x="320" y="354" text-anchor="middle" fill="#fff" opacity=".82" font-family="Arial, Helvetica, sans-serif" font-size="17" letter-spacing="3">${categoryLabel}</text>
</svg>
`;
}

async function generateProductImages() {
  const directory = path.join(__dirname, "public", "images", "products");
  await fs.promises.mkdir(directory, { recursive: true });
  let created = 0;
  for (const product of [...legacyProductImages, ...seedProducts]) {
    const relativePath = product.image.replace(/^\/+/, "").split("/").join(path.sep);
    const filePath = path.join(__dirname, "public", relativePath);
    try {
      await fs.promises.writeFile(filePath, productImageSvg(product), { flag: "wx" });
      created += 1;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  return created;
}

function seedPasswordFor(role, env = process.env) {
  const override = env[`SEED_${role.toUpperCase()}_PASSWORD`];
  const password = override || env.SEED_PASSWORD;
  if (!password) {
    throw new Error(`Set SEED_PASSWORD or SEED_${role.toUpperCase()}_PASSWORD before seeding.`);
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(`The seed password for ${role} must be 8 or more characters and no more than 72 UTF-8 bytes.`);
  }
  return password;
}

async function seedDatabase() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PRODUCTION_SEED !== "true") {
    throw new Error("Seeding is disabled in production unless ALLOW_PRODUCTION_SEED=true is explicitly set.");
  }

  const usersToSeed = seedUsers.map((user) => ({
    ...user,
    password: seedPasswordFor(user.role),
  }));
  const createdImages = await generateProductImages();
  await connectDB();
  try {
    let insertedUsers = 0;
    for (const user of usersToSeed) {
      const passwordHash = await bcrypt.hash(user.password, BCRYPT_ROUNDS);
      const result = await User.updateOne(
        { email: user.email },
        {
          $setOnInsert: {
            fullName: user.fullName,
            email: user.email,
            role: user.role,
            passwordHash,
            isActive: true,
            tokenVersion: 0,
          },
        },
        { upsert: true, setDefaultsOnInsert: true }
      );
      insertedUsers += result.upsertedCount;
    }

    const categories = new Map();
    let insertedCategories = 0;
    for (const category of seedCategories) {
      const result = await Category.updateOne(
        { name: category.name },
        { $setOnInsert: { ...category, isActive: true } },
        { upsert: true, setDefaultsOnInsert: true }
      );
      insertedCategories += result.upsertedCount;
      const savedCategory = await Category.findOne({ name: category.name }).select("_id").lean();
      if (!savedCategory) throw new Error(`Unable to load seeded category "${category.name}".`);
      categories.set(category.name, savedCategory._id);
    }

    let insertedProducts = 0;
    for (const product of seedProducts) {
      const result = await Product.updateOne(
        { productName: product.productName },
        {
          $setOnInsert: {
            productName: product.productName,
            categoryId: categories.get(product.category),
            purchasePrice: product.purchasePrice,
            sellingPrice: product.sellingPrice,
            quantity: product.quantity,
            lowStockThreshold: product.lowStockThreshold,
            expirationDate: product.expirationDate,
            image: product.image,
          },
        },
        { upsert: true, setDefaultsOnInsert: true }
      );
      insertedProducts += result.upsertedCount;
    }

    console.log(`Seed complete: ${insertedUsers} users, ${insertedCategories} categories, ${insertedProducts} products inserted; ${createdImages} SVG product images created.`);
    console.log(`Seed account emails: ${seedUsers.map((user) => user.email).join(", ")}`);
    console.log("Existing records were left unchanged. Password values were not printed.");
  } finally {
    await mongoose.disconnect();
  }
}

function redactSecrets(message) {
  let safeMessage = message;
  const secrets = [
    process.env.MONGO_URI,
    process.env.SEED_PASSWORD,
    ...seedUsers.map((user) => process.env[`SEED_${user.role.toUpperCase()}_PASSWORD`]),
  ].filter(Boolean);
  for (const secret of secrets) safeMessage = safeMessage.split(secret).join("[redacted]");
  return safeMessage;
}

if (require.main === module) {
  require("dotenv").config();
  seedDatabase().catch((error) => {
    console.error(`Database seeding failed: ${redactSecrets(error.message || String(error))}`);
    process.exitCode = 1;
  });
}

module.exports = {
  seedDatabase,
  seedPasswordFor,
  seedCategories,
  seedProducts,
  legacyProductImages,
  generateProductImages,
};
