import "dotenv/config";
import { pool } from "../db/pool.js";

const catalog = [
  {
    category: ["App Premium", "app"],
    product: ["Canva Premium", "canva", "Akses fitur premium Canva untuk desain dan produktivitas harian.", 3000, 9500],
    packages: [
      ["1 Hari", 3000], ["3 Hari", 5000], ["7 Hari", 7000], ["1 Bulan", 10000],
      ["2 Bulan", 12000], ["3 Bulan", 15000], ["4 Bulan", 18000], ["5 Bulan", 22000],
      ["6 Bulan", 25000], ["1 Tahun · Garansi Penuh", 30000],
    ],
  },
  {
    category: ["App Premium", "app"],
    product: ["Netflix Premium", "netflix", "Pilihan profil privat dengan durasi yang fleksibel sesuai kebutuhan.", 5000, 13500],
    packages: [
      ["1P1U · 1 Hari", 6000], ["1P1U · 3 Hari", 12000], ["1P1U · 1 Minggu", 18000], ["1P1U · 1 Bulan", 40000],
      ["1P2U · 1 Hari", 5000], ["1P2U · 3 Hari", 8000], ["1P2U · 1 Minggu", 15000], ["1P2U · 2 Minggu", 22000],
      ["1P2U · 1 Bulan", 28000],
    ],
  },
  {
    category: ["App Premium", "app"],
    product: ["Zoom Pro", "zoom", "Pertemuan lebih leluasa untuk kelas, pekerjaan, dan acara daring.", 5000, 8500],
    packages: [
      ["1 Hari", 5000], ["3 Hari", 8000], ["7 Hari", 14000], ["2 Minggu", 20000], ["1 Bulan", 30000],
    ],
  },
  {
    category: ["Jasa Desain", "design"],
    product: ["Jasa Desain Grafis", "design", "Desain visual yang disesuaikan dengan kebutuhan dan identitas Anda.", 40000, 44000],
    packages: [
      ["Feed Media Sosial", 60000], ["Carousel Media Sosial", 40000], ["Poster / Flyer", 130000],
      ["Banner", 180000], ["Sertifikat / E-Sertifikat", 45000], ["Company Profile / Booklet", 200000],
    ],
  },
  {
    category: ["Jasa Edit Video", "video"],
    product: ["Jasa Edit Video", "video", "Editing rapi untuk konten, tugas, promosi, dan berbagai kebutuhan lain.", 50000, 27000],
    packages: [
      ["2–3 Menit", 50000], ["4–5 Menit", 75000], ["6–7 Menit", 95000],
      ["8–9 Menit", 115000], ["10 Menit", 125000],
    ],
  },
];

async function getOrCreateCategory(connection, [name, slug]) {
  await connection.execute("INSERT IGNORE INTO categories (name, slug) VALUES (?, ?)", [name, slug]);
  const [rows] = await connection.execute("SELECT id FROM categories WHERE slug = ? LIMIT 1", [slug]);
  return rows[0].id;
}

async function getOrCreateProduct(connection, categoryId, [name, slug, description, basePrice, costPrice]) {
  await connection.execute(
    `INSERT IGNORE INTO products (category_id, name, slug, description, is_available)
     VALUES (?, ?, ?, ?, 1)`,
    [categoryId, name, slug, description],
  );
  const [rows] = await connection.execute("SELECT id FROM products WHERE slug = ? LIMIT 1", [slug]);
  if (!rows.length) throw new Error(`Produk ${slug} tidak dapat dibuat.`);
  return { id: rows[0].id, basePrice, costPrice };
}

async function seedCatalog() {
  const connection = await pool.getConnection();
  let lockAcquired = false;
  let insertedPackages = 0;
  try {
    const [locks] = await connection.execute("SELECT GET_LOCK('nexora.seed-catalog', 10) AS acquired");
    lockAcquired = Number(locks[0]?.acquired) === 1;
    if (!lockAcquired) throw new Error("Tidak dapat mengunci proses seed katalog.");
    await connection.beginTransaction();

    for (const entry of catalog) {
      const categoryId = await getOrCreateCategory(connection, entry.category);
      const product = await getOrCreateProduct(connection, categoryId, entry.product);
      for (const [name, price] of entry.packages) {
        const [existing] = await connection.execute(
          "SELECT id FROM product_packages WHERE product_id = ? AND name = ? LIMIT 1",
          [product.id, name],
        );
        if (existing.length) continue;
        await connection.execute(
          `INSERT INTO product_packages (product_id, name, sale_price, cost_price, is_available)
           VALUES (?, ?, ?, ?, 1)`,
          [product.id, name, price, product.costPrice],
        );
        insertedPackages += 1;
      }
    }
    await connection.commit();
    console.log(`Catalog ready: ${catalog.length} products; inserted ${insertedPackages} missing package rates.`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (lockAcquired) await connection.execute("SELECT RELEASE_LOCK('nexora.seed-catalog')");
    connection.release();
  }
}

seedCatalog()
  .catch((error) => {
    console.error(`Catalog seed failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
