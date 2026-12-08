const crypto = require("crypto");
const fs = require("fs");
const mongoose = require("mongoose");
const path = require("path");
const sharp = require("sharp");
const connectDB = require("./config/db");
const Product = require("./models/Product");

const ROOT = __dirname;
const PHOTO_DIRECTORY = path.join(ROOT, "product-photos");
const OUTPUT_DIRECTORY = path.join(ROOT, "uploads", "products");
const PUBLIC_IMAGE_DIRECTORY = path.join(ROOT, "public", "images", "products");
const PHOTO_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const EXTENSION_PRIORITY = new Map([[".jpg", 0], [".jpeg", 1], [".png", 2], [".webp", 3]]);

function slugifyProductName(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function expectedPhotoFilename(productName) {
  return `${slugifyProductName(productName)}.jpg`;
}

async function writePhotoReadme(products) {
  const lines = [
    "Mini-Mart product photos",
    "",
    "Add one product photo per line below using the expected filename. Supported extensions: .jpg, .jpeg, .png, .webp.",
    "Filenames are matched by the product-name slug, case-insensitively; the extension is ignored.",
    "This list is refreshed from MongoDB whenever `npm run import:photos` runs.",
    "",
  ];
  for (const product of products) {
    lines.push(`${product.productName}: ${expectedPhotoFilename(product.productName)}`);
  }
  await fs.promises.mkdir(PHOTO_DIRECTORY, { recursive: true });
  await fs.promises.writeFile(path.join(PHOTO_DIRECTORY, "README.txt"), `${lines.join("\r\n")}\r\n`, "utf8");
}

async function readPhotoFiles() {
  const entries = await fs.promises.readdir(PHOTO_DIRECTORY, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && PHOTO_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => ({
      name: entry.name,
      path: path.join(PHOTO_DIRECTORY, entry.name),
      slug: path.parse(entry.name).name.toLowerCase(),
      extension: path.extname(entry.name).toLowerCase(),
    }))
    .sort((left, right) => (
      (EXTENSION_PRIORITY.get(left.extension) - EXTENSION_PRIORITY.get(right.extension))
      || left.name.toLowerCase().localeCompare(right.name.toLowerCase())
    ));
}

async function fileExists(filePath) {
  try {
    await fs.promises.access(filePath, fs.constants.F_OK);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function localImageFilePath(imageUrl) {
  if (typeof imageUrl !== "string" || !imageUrl.startsWith("/")) return null;
  const isUpload = imageUrl.startsWith("/uploads/");
  const root = path.resolve(ROOT, isUpload ? "uploads" : "public");
  const relativePath = imageUrl.slice(isUpload ? "/uploads/".length : 1).split("/").join(path.sep);
  const filePath = path.resolve(root, relativePath);
  if (filePath === root || !filePath.startsWith(`${root}${path.sep}`)) return null;
  return filePath;
}

async function writeWebp(sourcePath, outputPath) {
  const tempPath = `${outputPath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp.webp`;
  try {
    await sharp(sourcePath)
      .rotate()
      .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(tempPath);
    await fs.promises.rename(tempPath, outputPath);
  } finally {
    try {
      await fs.promises.unlink(tempPath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

async function keepSvgFallback(product, slug) {
  const imagePath = `/images/products/${slug}.svg`;
  const filePath = path.join(PUBLIC_IMAGE_DIRECTORY, `${slug}.svg`);
  if (product.image) {
    const currentImageFile = localImageFilePath(product.image);
    if (!currentImageFile || await fileExists(currentImageFile)) return false;
  }
  if (!(await fileExists(filePath))) return false;
  product.image = imagePath;
  await product.save();
  return true;
}

async function importProductPhotos() {
  await fs.promises.mkdir(PHOTO_DIRECTORY, { recursive: true });
  await connectDB();
  try {
    const products = await Product.find({}).sort({ productName: 1 });
    await writePhotoReadme(products);
    const photoFiles = await readPhotoFiles();
    const photosBySlug = new Map();
    for (const photo of photoFiles) {
      const matches = photosBySlug.get(photo.slug) || [];
      matches.push(photo);
      photosBySlug.set(photo.slug, matches);
    }

    await fs.promises.mkdir(OUTPUT_DIRECTORY, { recursive: true });
    const matchedFiles = new Set();
    const productsWithoutPhotos = [];
    let updatedProducts = 0;
    let repairedSvgPaths = 0;

    for (const product of products) {
      const slug = slugifyProductName(product.productName);
      const matches = photosBySlug.get(slug);
      if (!matches || matches.length === 0) {
        const repaired = await keepSvgFallback(product, slug);
        if (repaired) repairedSvgPaths += 1;
        productsWithoutPhotos.push({
          name: product.productName,
          image: product.image || "no existing image",
        });
        continue;
      }

      for (const match of matches) matchedFiles.add(match.name);
      const sourcePhoto = matches[0];
      const outputFilename = `${slug}.webp`;
      const outputPath = path.join(OUTPUT_DIRECTORY, outputFilename);
      await writeWebp(sourcePhoto.path, outputPath);
      product.image = `/uploads/products/${outputFilename}`;
      await product.save();
      updatedProducts += 1;
    }

    const unmatchedFiles = photoFiles.filter((photo) => !matchedFiles.has(photo.name));
    console.log(`Products updated with photos: ${updatedProducts}`);
    console.log(`Products with no photo found: ${productsWithoutPhotos.length}`);
    for (const product of productsWithoutPhotos) {
      console.log(`  - ${product.name} (kept ${product.image})`);
    }
    console.log(`SVG image paths repaired: ${repairedSvgPaths}`);
    console.log(`Photo files matched no product: ${unmatchedFiles.length}`);
    for (const photo of unmatchedFiles) console.log(`  - ${photo.name}`);
    return {
      updatedProducts,
      productsWithoutPhotos,
      unmatchedFiles: unmatchedFiles.map((photo) => photo.name),
      repairedSvgPaths,
    };
  } finally {
    await mongoose.disconnect();
  }
}

function redactDatabaseUri(message) {
  const uri = process.env.MONGO_URI;
  return uri ? String(message).split(uri).join("[redacted]") : String(message);
}

if (require.main === module) {
  require("dotenv").config();
  importProductPhotos().catch((error) => {
    console.error(`Photo import failed: ${redactDatabaseUri(error.message || error)}`);
    process.exitCode = 1;
  });
}

module.exports = {
  slugifyProductName,
  expectedPhotoFilename,
  writePhotoReadme,
  readPhotoFiles,
  writeWebp,
  importProductPhotos,
};
